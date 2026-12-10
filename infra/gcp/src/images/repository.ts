import * as GCP from "@alchemy.run/gcp";
import * as Output from "alchemy/Output";
import * as Effect from "effect/Effect";
import * as Redacted from "effect/Redacted";
import { execFile } from "node:child_process";
import { promisify } from "node:util";

const execFileAsync = promisify(execFile);

/**
 * One Artifact Registry repo for every image (Nest API, compactor, spend guard).
 *
 * Cleanup keeps only two deploys of each image: the running one and the one
 * before it (to roll back to). Each push writes three versions (the index, the
 * linux/amd64 image and its attestation), so that is 6 versions per image.
 * A version matching a KEEP rule is never deleted; every other version is
 * deleted regardless of age. GCP applies cleanup about once a day, so a third
 * deploy can sit in the repo until the next run.
 */
export const imagesRepository = GCP.ArtifactRegistry.Repository("Images", {
  repositoryId: "nest",
  format: "DOCKER",
  description: "Product Nest API images",
  cleanupPolicyDryRun: false,
  cleanupPolicies: {
    "keep-recent": {
      id: "keep-recent",
      action: "KEEP",
      mostRecentVersions: { packageNamePrefixes: ["api", "spend-guard"], keepCount: 6 },
    },
    "delete-the-rest": {
      id: "delete-the-rest",
      action: "DELETE",
      condition: { tagState: "ANY" },
    },
  },
});

let pushToken: Promise<Redacted.Redacted<string>> | undefined;

/**
 * Laptop-only `gcloud` access token for `docker push`, fetched once per run.
 * Both images must share one value so their registry props stay identical.
 */
export const registryPushToken = Effect.promise(() => {
  pushToken ??= execFileAsync("gcloud", ["auth", "print-access-token"], {
    encoding: "utf8",
  }).then(({ stdout }) => Redacted.make(stdout.trim()));
  return pushToken;
});

/**
 * `name@sha256:…` after a push, else the tag. A digest changes the Cloud Run
 * spec on every rebuild, so a new image always rolls out a new revision.
 */
export function pinnedImageRef({
  image,
}: {
  image: { imageRef: Output.Output<string>; repoDigest: Output.Output<string | undefined> };
}) {
  return Output.map(Output.all(image.imageRef, image.repoDigest), ([imageRef, repoDigest]) =>
    repoDigest?.includes("@sha256:") ? repoDigest : imageRef,
  );
}
