import { queryKeyPrefixes } from "@/data-access-layer/query-keys";
import { authService } from "@/services/auth";
import { mutationOptions } from "@tanstack/react-query";

export const githubAuthRedirect = {
  to: "/auth/github",
  search: { returnTo: "/projects" },
} as const;

/**
 * Connects GitHub to the signed-in account, or signs in with GitHub when nobody
 * is. Either way Firebase returns the GitHub token the repository pages use.
 */
export const connectGithubMutationOptions = mutationOptions<void, unknown, void>({
  mutationKey: ["github", "connect"],
  mutationFn: async () => {
    if (authService.getSnapshot().user) {
      await authService.connectGithub();
      return;
    }
    await authService.signInWithOAuth({ provider: "github", returnTo: "/" });
  },
  meta: { invalidates: [[queryKeyPrefixes.githubRepos], [queryKeyPrefixes.github]] },
});
