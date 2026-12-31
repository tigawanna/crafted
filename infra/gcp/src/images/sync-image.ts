import * as Docker from "@alchemy.run/docker";
import * as Output from "alchemy/Output";
import * as Effect from "effect/Effect";
import { fileURLToPath } from "node:url";
import { imagesRepository, pinnedImageRef, registryPushToken } from "./repository.ts";

const syncRoot = fileURLToPath(new URL("../../../../apps/sync/", import.meta.url));

/** Build + push of the Go sync server (`apps/sync`) as `sync`. */
export const syncImage = Effect.gen(function* () {
  const images = yield* imagesRepository;
  const password = yield* registryPushToken;

  const image = yield* Docker.Image("SyncImage", {
    // Built from parts, not `images.registryUri`: Alchemy's repository update
    // returns the patch response, which has no registryUri, so after any
    // repository change the name came out as "/sync" and the build failed.
    name: Output.interpolate`${images.location}-docker.pkg.dev/${images.project}/${images.repositoryId}/sync`,
    tag: "latest",
    build: {
      context: syncRoot,
      dockerfile: "Dockerfile",
      platform: "linux/amd64",
      // No provenance/SBOM attestations: the push is one image manifest instead
      // of an index plus an attestation, so each deploy is one registry
      // version and the cleanup policy's keepCount counts deploys.
      options: ["--provenance=false", "--sbom=false"],
    },
    registry: {
      server: Output.interpolate`${images.location}-docker.pkg.dev`,
      username: "oauth2accesstoken",
      password,
    },
  });

  return { images, image, imageRef: pinnedImageRef({ image }) };
});
