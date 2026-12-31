/**
 * The user's GitHub token. Firebase returns one only at the moment GitHub is
 * connected, so it is kept in this browser until sign-out. It goes to
 * api.github.com and nowhere else: never to our server.
 *
 * The user id is stored with it so another account on the same browser cannot
 * pick it up.
 */
import { z } from "zod";

const STORAGE_KEY = "cravfted:github-token";
const storedToken = z.object({ userId: z.string().min(1), token: z.string().min(1) });

export type GithubTokenStore = {
  read(input: { userId: string }): string | null;
  save(input: { userId: string; token: string }): void;
  clear(): void;
};

export const githubTokenStore: GithubTokenStore = {
  read({ userId }) {
    try {
      const parsed = storedToken.safeParse(JSON.parse(localStorage.getItem(STORAGE_KEY) ?? "null"));
      return parsed.success && parsed.data.userId === userId ? parsed.data.token : null;
    } catch {
      return null; // storage is blocked or holds something else: not connected
    }
  },
  save({ userId, token }) {
    localStorage.setItem(STORAGE_KEY, JSON.stringify({ userId, token }));
  },
  clear() {
    try {
      localStorage.removeItem(STORAGE_KEY);
    } catch {
      // Storage is blocked, so nothing was saved either.
    }
  },
};
