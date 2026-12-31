import { createHash, randomBytes } from "node:crypto";
import { createServer } from "node:http";
import { z } from "zod";
import { apiOrigin, authEmulatorOrigin } from "./auth";

type Callback = { code: string | null; state: string | null };

/**
 * Plays the desktop app: waits on a local address for the browser to come back,
 * then swaps the code for a Firebase session. See apps/desktop/internal/auth.
 */
export async function startDesktopSignIn() {
  const verifier = randomBytes(32).toString("base64url");
  const state = randomBytes(32).toString("base64url");
  const server = createServer();
  const callback = new Promise<Callback>((resolve) => {
    server.on("request", (request, response) => {
      const url = new URL(request.url ?? "/", "http://127.0.0.1");
      if (url.pathname === "/auth/callback") {
        resolve({ code: url.searchParams.get("code"), state: url.searchParams.get("state") });
      }
      response.end("You can close this tab.");
    });
  });
  await new Promise<void>((ready) => server.listen(0, "127.0.0.1", ready));
  const address = server.address();
  if (!address || typeof address === "string") throw new Error("No local port");
  const redirectUri = `http://127.0.0.1:${address.port}/auth/callback`;

  return {
    state,
    callback,
    page: `/auth/desktop?${new URLSearchParams({
      codeChallenge: createHash("sha256").update(verifier).digest("base64url"),
      state,
      redirectUri,
    }).toString()}`,
    redeem: ({ code, codeVerifier = verifier }: { code: string; codeVerifier?: string }) =>
      fetch(`${apiOrigin}/api/auth/desktop/token`, {
        method: "POST",
        headers: { "Content-Type": "application/json" },
        body: JSON.stringify({ code, codeVerifier, redirectUri }),
      }),
    close: () => server.close(),
  };
}

/** Trades the server's custom token for an ID token, as Firebase does for the app. */
export async function exchangeCustomToken({ customToken }: { customToken: string }) {
  const response = await fetch(
    `${authEmulatorOrigin}/identitytoolkit.googleapis.com/v1/accounts:signInWithCustomToken?key=e2e`,
    {
      method: "POST",
      headers: { "Content-Type": "application/json" },
      body: JSON.stringify({ token: customToken, returnSecureToken: true }),
    },
  );
  if (!response.ok) throw new Error(`Custom token refused: ${await response.text()}`);
  return z.object({ idToken: z.string() }).parse(await response.json()).idToken;
}
