import { authService } from "@/services/auth";
import { GithubTokenRejectedError } from "@/services/github/github-api";
import { githubTokenStore } from "@/services/github/token-store";

export function readGithubToken(): string | null {
  const userId = authService.getSnapshot().user?.id;
  return userId ? githubTokenStore.read({ userId }) : null;
}

/**
 * Runs a GitHub request with the stored token. Null means "not connected", which
 * the pages answer with the Connect button; a revoked token ends up there too.
 */
export async function withGithubToken<T>({
  request,
}: {
  request: (input: { token: string }) => Promise<T>;
}): Promise<T | null> {
  await authService.readViewer();
  const token = readGithubToken();
  if (!token) return null;
  try {
    return await request({ token });
  } catch (error: unknown) {
    if (!(error instanceof GithubTokenRejectedError)) throw error;
    githubTokenStore.clear();
    return null;
  }
}
