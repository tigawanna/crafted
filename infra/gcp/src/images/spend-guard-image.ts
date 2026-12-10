import * as Docker from "@alchemy.run/docker";
import * as Output from "alchemy/Output";
import * as Effect from "effect/Effect";
import { fileURLToPath } from "node:url";
import { imagesRepository, pinnedImageRef, registryPushToken } from "./repository.ts";

const spendGuardRoot = fileURLToPath(new URL("../../spend-guard/", import.meta.url));

/** Laptop-only build + push of the Go `infra/gcp/spend-guard` as `spend-guard`. */
export const spendGuardImage = Effect.gen(function* () {
  const images = yield* imagesRepository;
  const password = yield* registryPushToken;

  const image = yield* Docker.Image("SpendGuardImage", {
    // Built from parts, not `images.registryUri`: Alchemy's repository update
    // returns the patch response, which has no registryUri, so after any
    // repository change the name came out as "/spend-guard" and the build failed.
    name: Output.interpolate`${images.location}-docker.pkg.dev/${images.project}/${images.repositoryId}/spend-guard`,
    tag: "latest",
    build: {
      context: spendGuardRoot,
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
