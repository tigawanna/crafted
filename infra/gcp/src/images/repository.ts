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
 * Cleanup keeps storage under the 0.5 GB free tier: every deploy pushes a new
 * `api` image (~105 MB). A version matching a KEEP rule is never deleted, so the
 * newest versions of each image survive however old they are. Each push writes
 * three versions (the index, the linux/amd64 image and its attestation), so 9
 * versions is the last three deploys of each image — enough for the running
 * revision (always the latest push) plus two to roll back to. GCP applies
 * cleanup about once a day.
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
      mostRecentVersions: { packageNamePrefixes: ["api", "spend-guard"], keepCount: 9 },
    },
    "delete-older-than-7d": {
      id: "delete-older-than-7d",
      action: "DELETE",
      condition: { tagState: "ANY", olderThan: "604800s" },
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
