import * as Docker from "@alchemy.run/docker";
import * as Output from "alchemy/Output";
import * as Effect from "effect/Effect";
import { fileURLToPath } from "node:url";
import { imagesRepository, pinnedImageRef, registryPushToken } from "./repository.ts";

/** Monorepo root: Nest Dockerfile COPYs workspace packages. */
const repoRoot = fileURLToPath(new URL("../../../../", import.meta.url));

/**
 * Laptop-only build + push of the Nest image (HTTP service and compactor job).
 * Import from the stack and Alchemy classes only — never from a Function body.
 */
export const nestImage = Effect.gen(function* () {
  const images = yield* imagesRepository;
  const password = yield* registryPushToken;

  const image = yield* Docker.Image("NestImage", {
    // Built from parts, not `images.registryUri`: Alchemy's repository update
    // returns the patch response, which has no registryUri, so after any
    // repository change the name came out as "/api" and the build failed.
    name: Output.interpolate`${images.location}-docker.pkg.dev/${images.project}/${images.repositoryId}/api`,
    tag: "latest",
    build: {
      context: repoRoot,
      dockerfile: "apps/nest/Dockerfile",
      platform: "linux/amd64",
    },
    registry: {
      server: Output.interpolate`${images.location}-docker.pkg.dev`,
      username: "oauth2accesstoken",
      password,
    },
  });

  return { images, image, imageRef: pinnedImageRef({ image }) };
});
