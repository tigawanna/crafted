# Phase 1 — Desktop sign-in

Goal: a desktop user signs in with the same Firebase account as the web app,
through the system browser, and stays signed in across restarts.

## Constraints

- Firebase stays the only identity. No second auth runtime, no Better Auth.
- Firebase does not redirect authorization codes to a native URI scheme, and
  `signInWithPopup`/`signInWithRedirect` inside a WebView is unreliable (Google
  blocks embedded user agents). So sign-in happens in the **system browser**.
- An ID token must never travel in a URL (history, logs, other apps that claim
  the scheme). Only a short-lived, single-use code does.
- Tokens live in the OS keychain, not `localStorage` or WebView IndexedDB.

## Flow (PKCE handoff)

```mermaid
sequenceDiagram
  participant D as Desktop (Go + WebView)
  participant B as System browser (web app)
  participant N as Nest
  participant F as Firebase
  D->>D: verifier, challenge=S256(verifier), state
  D->>B: open https://<web>/auth/desktop?challenge&state&redirect=cravfted://auth/callback
  B->>F: normal web sign-in (password / Google / GitHub)
  B->>N: POST /api/auth/desktop/code {challenge, state, redirect} + Bearer ID token
  N->>N: store {code, uid, challenge, redirect} TTL 60s
  N-->>B: {code}
  B->>D: navigate cravfted://auth/callback?code&state
  D->>D: check state
  D->>N: POST /api/auth/desktop/token {code, verifier}
  N->>N: check S256(verifier)=challenge, single use, unexpired
  N->>F: createCustomToken(uid)
  N-->>D: {customToken}
  D->>F: signInWithCustomToken (REST) → idToken + refreshToken
  D->>D: refreshToken → keychain
```

Why a custom token: it turns "proved who you are in the browser" into a full
Firebase session on the desktop, including a refresh token, with no new token
format for Nest to verify. Every existing Nest route keeps working unchanged.

## Work items

### Nest (`apps/nest/src/auth/desktop-handoff/`)

1. `POST /api/auth/desktop/code` — authenticated (existing guard). Body:
   `challenge` (base64url, 43 chars), `state`, `redirect`. Reject unless
   `redirect` is in the allowlist (`DESKTOP_REDIRECT_URIS` env). Store the code
   (32 random bytes, hashed at rest) with `firebaseUid`, `challenge`, expiry.
2. `POST /api/auth/desktop/token` — public, rate limited per IP. Look up by
   code hash, check expiry and single use (delete on read), verify
   `base64url(sha256(verifier)) === challenge`, then
   `FirebaseAdminService.createCustomToken(uid)`. Refuse banned/disabled users.
3. Storage: a small Drizzle table (`desktop_auth_code`) or the existing cache.
   Postgres keeps it consistent across Cloud Run instances; TTL sweep in the
   existing jobs module.
4. Tests: wrong verifier, reused code, expired code, disallowed redirect,
   banned user. Follow `testing-strategy` security invariants.

### Infra (`infra/gcp`)

- Runtime SA needs `roles/iam.serviceAccountTokenCreator` **on itself** so
  ADC can `signBlob` for custom tokens (decision D3). Local dev uses the
  emulator, which signs without IAM.
- Add the desktop paths to the API Gateway spec (`token` is unauthenticated at
  the Gateway, like other public Nest routes).

### Web (`apps/web/src/routes/auth/desktop.tsx`)

- Validate `challenge`, `state`, `redirect` with Zod. Do not pass `redirect`
  through `sanitizeReturnTo`; compare it to a client allowlist and let Nest
  enforce the real one.
- If signed out, run the normal sign-in, then come back here (`returnTo`).
- Show "Open CraVfted desktop?" with the account email and a button. On click,
  mint the code and `window.location.assign(redirect + "?code&state")`. Keep a
  "Didn't open? Copy code" fallback for platforms where the scheme fails.

### Desktop Go (`apps/desktop/auth/`)

- `AuthService` bound to Wails: `StartSignIn()`, `SignOut()`, `GetIdToken(force)`,
  `Session()`; emits `auth:changed`.
- PKCE + state generated in Go; open the browser with `app.Browser.OpenURL`.
- Receive the callback from `ApplicationLaunchedWithUrl` **and**
  `SingleInstance.OnSecondInstanceLaunch` (Linux/Windows start a second
  process for each URL open).
- Firebase REST: `accounts:signInWithCustomToken` then
  `securetoken.googleapis.com/v1/token` for refresh. Honour
  `FIREBASE_AUTH_EMULATOR_HOST` in dev.
- Keychain via `github.com/zalando/go-keyring` (macOS Keychain, Windows
  Credential Manager, Secret Service on Linux). If Secret Service is missing,
  stay signed in for the session only and say so in the UI.

### Desktop frontend

- A desktop `AuthService` implementation that satisfies the same
  `AuthSnapshot` shape as web (`loading` / `authenticated` / `unauthenticated`)
  by calling the Go bindings. Moving `services/auth/types.ts` into a shared
  package (e.g. `@repo/isomorphic/auth`) lets both hosts import it.
- Sync transport and AI calls get their bearer from `GetIdToken`.

### Wails config

- `build/config.yml`: add `protocols: [{ scheme: cravfted, description: ... }]`
  and `cravfted-dev` for dev builds; regenerate build assets.
- `main.go`: enable `SingleInstance{UniqueID: "com.cravfted.desktop"}`.

## Dev vs prod

| Env   | Web origin               | Redirect                       | Firebase      |
| ----- | ------------------------ | ------------------------------ | ------------- |
| Local | `http://localhost:<web>` | `cravfted-dev://auth/callback` | Auth emulator |
| Prod  | production Hosting       | `cravfted://auth/callback`     | live project  |

If the dev scheme cannot be registered (unpackaged Linux `wails3 dev`), Go may
listen once on `127.0.0.1:<random>` and use `http://127.0.0.1:<port>/callback`
as the redirect. Allow loopback only when `NODE_ENV !== production` in Nest.

## Failure handling

- State mismatch, expired code, or reused code → show "Sign-in expired, try
  again" and restart the flow; never retry the token call automatically.
- Refresh token revoked (password change, account disabled) → clear keychain,
  emit `unauthenticated`.
- Sign-out → delete keychain entry, drop in-memory ID token. Local data stays
  (same rule as web OPFS: whatever is on the device is yours).

## Spike checklist (do this before the full build)

- [ ] `cravfted-dev://` opens the running app on Linux (packaged `.deb`),
      macOS, and Windows; URL reaches Go in the first instance.
- [ ] Emulator: Nest mints a custom token, Go exchanges it, ID token works on
      `GET /api/sync/events`.
- [ ] Refresh token survives restart via keychain.
- [ ] Measure: total time from click to signed in.
