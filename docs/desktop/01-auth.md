# Phase 1 — Desktop sign-in

Goal: a desktop user signs in with the same Firebase account as the web app,
through the system browser, and stays signed in across restarts.

Status:

| Part                                   | State                                            |
| -------------------------------------- | ------------------------------------------------ |
| Nest handoff endpoints + table         | **Done** (`apps/nest/src/auth/desktop-handoff/`) |
| Gateway policy + runtime SA `signBlob` | **Done in code**, not deployed                   |
| Shared contract (`@repo/isomorphic`)   | **Done** (`auth/desktop-handoff.ts`)             |
| Web `/auth/desktop` page               | **Done**                                         |
| Desktop Go auth service + keychain     | **Done** (`apps/desktop/internal/auth/`)                  |
| Wails protocol + single instance       | **Done** (see note on ignored `build/`)          |
| Desktop sign-in card                   | **Done** (minimal, on the home route)            |
| Manual spike on real devices           | **Not done** — checklist at the end              |

## Constraints

- Firebase stays the only identity. No second auth runtime, no Better Auth.
- Firebase does not redirect authorization codes to a native URI scheme, and
  `signInWithPopup`/`signInWithRedirect` inside a WebView is unreliable (Google
  blocks embedded user agents). So sign-in happens in the **system browser**.
- An ID token must never travel in a URL (history, logs, other apps that claim
  the scheme). Only a short-lived, single-use code does.
- Tokens live in the OS keychain, not `localStorage` or WebView IndexedDB.
- **API Gateway is optional.** It is injected per deployment target as a soft
  buffer. Every desktop call must work identically against the Gateway URL or
  Nest directly (see [Topology](#topology-gateway-or-direct)).

## Flow (PKCE handoff)

```mermaid
sequenceDiagram
  participant D as Desktop (Go + WebView)
  participant B as System browser (web app)
  participant N as Nest
  participant F as Firebase
  D->>D: verifier, challenge=S256(verifier), state
  D->>B: open https://<web>/auth/desktop?challenge&state&redirect=<callback>
  B->>F: normal web sign-in (password / Google / GitHub)
  B->>N: POST /api/auth/desktop/code {codeChallenge, redirectUri} + Bearer ID token
  N->>N: store {sha256(code), userId, challenge, redirectUri} TTL 60s
  N-->>B: {code, expiresAt}
  B->>D: navigate <callback>?code&state
  D->>D: check state
  D->>N: POST /api/auth/desktop/token {code, codeVerifier, redirectUri}
  N->>N: delete row (single use), check expiry, redirect, S256(verifier)=challenge
  N->>F: createCustomToken(uid)
  N-->>D: {customToken}
  D->>F: signInWithCustomToken (REST) → idToken + refreshToken
  D->>D: refreshToken → keychain
```

`<callback>` is `cravfted://auth/callback` (deep link) or
`http://127.0.0.1:<port>/auth/callback` (loopback). `state` never reaches Nest;
the desktop app checks it locally.

Why a custom token: it turns "proved who you are in the browser" into a full
Firebase session on the desktop, including a refresh token, with no new token
format for Nest to verify. Every existing Nest route keeps working unchanged.

## Work items

### Nest (`apps/nest/src/auth/desktop-handoff/`) — done

| Route                          | Auth                      | Body                                            | Response              |
| ------------------------------ | ------------------------- | ----------------------------------------------- | --------------------- |
| `POST /api/auth/desktop/code`  | Firebase bearer (default) | `codeChallenge` (S256, 43 chars), `redirectUri` | `{ code, expiresAt }` |
| `POST /api/auth/desktop/token` | `@Public`                 | `code`, `codeVerifier` (43–128), `redirectUri`  | `{ customToken }`     |

- Errors: `400 REDIRECT_NOT_ALLOWED` on mint; `403 NO_FIREBASE_IDENTITY` when
  the caller has no Firebase mapping (dev admin bypass, mock users). Every
  redeem failure is the same `400 INVALID_GRANT`; banned users get `403`.
- Redirect allowlist (`redirect-uri.ts`), no env config:
  - `cravfted://auth/callback` everywhere; `cravfted-dev://auth/callback`
    outside production.
  - Loopback `http://127.0.0.1:<port>/auth/callback` or `http://[::1]:<port>/…`,
    **any port, every environment** (RFC 8252 §7.3). Not `localhost`, no
    query/fragment/userinfo, no normalisation tricks.
- Storage: `desktop_auth_code` (migration `0007_desktop_auth_code.sql`). Only
  `sha256(code)` is stored. Redeem is `DELETE … RETURNING`, so a code is gone
  after any attempt, right or wrong. Each mint drops that user's expired rows.
- Rate limits: mint 10/min per user, redeem 20/min per IP.
- `FirebaseAdminService.createCustomToken({ uid })` added. It needs a signer:
  - **Local, key file:** `GOOGLE_APPLICATION_CREDENTIALS=<service-account.json>`.
    Nest loads it with `cert()` (`auth/firebase/credential.ts`) and signs
    locally. `applicationDefault()` would instead call the IAM Credentials API
    even with a key file, which fails while that API is disabled.
  - **Local, emulator:** `FIREBASE_AUTH_EMULATOR_HOST`; tokens are unsigned.
  - **Local, user ADC:** `FIREBASE_SERVICE_ACCOUNT_EMAIL` plus Token Creator on
    that account and `iamcredentials.googleapis.com` enabled.
  - **Cloud Run:** ADC + `signBlob`. `infra/gcp` enables
    `iamcredentials.googleapis.com` (`IamCredentialsApi`) and grants the
    runtime SA Token Creator on itself (`NestSignsCustomTokens`).
  - Without a signer, redeem returns `503 CUSTOM_TOKEN_UNAVAILABLE` and Nest
    logs the cause.
- Tests: `desktop-handoff.spec.ts` (PKCE vs Web Crypto, allowlist cases) and
  `test/auth/desktop-handoff.e2e-spec.ts` (direct and Gateway topologies,
  wrong verifier, reuse, redirect binding, expiry, hash-only storage, ban).

### Infra (`infra/gcp`) — done in code, not deployed

- `nest-api.ts`: `NestSignsCustomTokens` grants the runtime SA
  `roles/iam.serviceAccountTokenCreator` **on itself** so ADC can `signBlob`.
  The emulator needs nothing.
- `gateway/openapi/policy.ts`: `post /api/auth/desktop/token` is public at the
  Gateway (desktop has no Firebase token yet). `code` stays Firebase-secured.

### Shared contract (`packages/isomorphic/src/auth/desktop-handoff.ts`) — done

Redirect allowlist, PKCE/state/code Zod schemas, and `desktopCallbackUrl`.
Nest DTOs, the web page, and tests all import it, so the allowlist cannot drift.

### Web (`apps/web/src/routes/auth/desktop.tsx`) — done

- Search: `codeChallenge`, `state`, `redirectUri`. Parsed loosely by the
  route; `DesktopHandoffComponent` checks them with the shared schemas and the
  allowlist (`production = import.meta.env.PROD`) and shows an "invalid link"
  state instead of minting.
- Signed out → `redirect` to `/auth?returnTo=<this href>`; the normal sign-in
  comes back here. `redirectUri` never goes through `sanitizeReturnTo`.
- Shows the account and an explicit "Open … desktop" button, so a link
  someone else sent cannot mint a code without a click. Mints with the
  generated client `desktopHandoffControllerCreateCode`, then
  `window.location.assign(desktopCallbackUrl(...))`.
- Client regenerated with `NEST_OPENAPI_URL=../infra/gcp/nest.openapi.json pnpm gen:api`
  (after `pnpm --dir apps/nest build` exports the spec).

### Desktop Go (`apps/desktop/internal/auth/`) — done

| File          | Role                                                                                                                         |
| ------------- | ---------------------------------------------------------------------------------------------------------------------------- |
| `config.go`   | Build-time defaults (`-ldflags -X`) + env overrides (table below)                                                            |
| `pkce.go`     | Verifier/challenge/state, constant-time state compare                                                                        |
| `callback.go` | Callback parsing (bound to the pending redirect) + one-shot loopback                                                         |
| `handoff.go`  | Web sign-in URL, Nest redeem (`400` → `ErrSignInExpired`)                                                                    |
| `firebase.go` | REST `signInWithCustomToken` + refresh; emulator-aware                                                                       |
| `store.go`    | Keychain (go-keyring) with in-memory fallback, `Persistent()`                                                                |
| `service.go`  | Wails-bound API: `Session`, `StartSignIn(useLoopback)`, `CancelSignIn`, `GetIdToken(force)`, `SignOut`; emits `auth:changed` |
| `signin.go`   | Browser flow, 5-minute timeout, supersede/cancel safety                                                                      |
| `session.go`  | Keychain restore at startup, refresh with rotation, revoke → signed out                                                      |

- `HandleDeepLink(service, url)` is a package function, not a method, so the
  WebView cannot call it. `main.go` feeds it from `ApplicationLaunchedWithUrl`
  and `SingleInstance.OnSecondInstanceLaunch`, then focuses the window.
- Refresh tokens never reach the WebView. Offline at startup keeps the saved
  token and retries on the next `GetIdToken`; a Firebase `400` signs out.
- Callback choice is automatic, detected once at startup
  (`Config.DeepLinksUsable`): loopback when `CRAVFTED_AUTH_LOOPBACK=1`, during
  `wails3 dev` (`FRONTEND_DEVSERVER_URL` set), or on Linux when `xdg-mime` finds
  no handler for the scheme; otherwise the deep link. `SessionInfo.deepLinks`
  tells the UI, which only offers "try another way" when deep links were used.
- Any completed sign-in focuses the window (`auth.OnSignedIn`) and the UI
  shows a "Signed in" toast.
- Tests (`go test -race ./auth/`): PKCE, callback parsing, loopback, and full
  sign-in/refresh/sign-out against a fake Nest + Firebase; forged state; revoked
  restore.

| Env var                       | Default (build)         | Purpose                            |
| ----------------------------- | ----------------------- | ---------------------------------- |
| `CRAVFTED_API_URL`            | `http://localhost:5040` | Gateway **or** Nest base URL       |
| `CRAVFTED_WEB_URL`            | `http://localhost:3040` | Serves `/auth/desktop`             |
| `CRAVFTED_FIREBASE_API_KEY`   | public web key          | Firebase REST                      |
| `FIREBASE_AUTH_EMULATOR_HOST` | unset                   | Auth emulator `host:port`          |
| `CRAVFTED_CALLBACK_SCHEME`    | `cravfted-dev`          | `cravfted` for production builds   |
| `CRAVFTED_AUTH_LOOPBACK`      | unset                   | `1` forces loopback on this device |

Logs (`apps/desktop/internal/applog/`): JSON lines in
`$XDG_STATE_HOME/CraVfted/logs/desktop.log` (`~/.local/state/…` on Linux,
`~/Library/Application Support/…` on macOS, `%LOCALAPPDATA%\…` on Windows),
plus text on stderr. Wails system messages go there too. `CRAVFTED_LOG_LEVEL`
= `debug` | `info` (default) | `warn` | `error`. Each failed step is logged with
the endpoint, status, and the server's `code`/`message`, never tokens, codes, or
verifiers. The UI shows only a short message pointing at the log.

Production builds set the defaults with
`-ldflags "-X github.com/tigawanna/crafted/apps/desktop/internal/auth.apiBaseURL=… -X ….callbackScheme=cravfted"`.

### Desktop frontend — done (minimal)

- `src/services/auth/desktop-auth.ts`: store over the bindings
  (`getSnapshot`, `observe`, `startSignIn`, `cancelSignIn`, `signOut`,
  `getIdToken`). In browser preview it reports "needs the desktop app".
- `use-desktop-auth.ts`: `useSyncExternalStore` hook.
- `routes/_dashboard/-components/AccountCard.tsx`: sign in, "browser didn't
  return? try another way" (loopback), cancel, sign out, keychain warning.
- Still to do: share `AuthSnapshot` types with web and give the sync
  transport its bearer from `desktopAuth.getIdToken` (phase 3).

### Wails config — done

- `build/config.yml` `protocols:` registers `cravfted` and `cravfted-dev`;
  `wails3 task common:update:build-assets` regenerated macOS plists and NSIS.
- `build/linux/Taskfile.yml` `generate:dotdesktop` now passes `Exec=… %u` and
  `MimeType=x-scheme-handler/cravfted;x-scheme-handler/cravfted-dev;`.
- `main.go`: `SingleInstance{UniqueID: "com.cravfted.desktop"}`.
- **`apps/desktop/.gitignore` ignores `build/`**, so these changes exist only
  on the machine that made them until `build/` (or the files above) is tracked.

## Topology: Gateway or direct

API Gateway is a soft buffer injected per deployment target. Desktop and Nest
must not depend on it.

- Desktop takes one API base URL at build time (`CRAVFTED_API_URL`, embedded
  via `-ldflags`, overridable by env in dev). It may be the Gateway URL or the
  Nest Cloud Run/local URL. Paths are identical (`/api/...`).
- Minting: the web app sends the Firebase ID token. Direct → Nest verifies it.
  Behind Gateway → Nest reads `X-Apigateway-Api-Userinfo` after checking the
  Gateway's Google token. Same `CurrentUserResolver`, same result.
- Redeeming: `@Public`, so Nest ignores forwarded identity and needs no caller.
  Same code path in both topologies.
- Afterwards the desktop sends its Firebase ID token as `Bearer`, exactly like
  the web app, so every other route behaves the same with or without Gateway.
- CSRF: Go sends no `Origin`, so the guard lets it through; the browser mint
  call carries the web origin, which is already in `TRUSTED_ORIGINS`.
- The e2e suite runs the flow in both topologies.

## Environments

| Env   | Web origin               | API base                    | Callbacks accepted                         | Firebase      |
| ----- | ------------------------ | --------------------------- | ------------------------------------------ | ------------- |
| Local | `http://localhost:<web>` | `http://localhost:5040`     | `cravfted-dev://`, `cravfted://`, loopback | Auth emulator |
| Prod  | production Hosting       | Gateway URL **or** Nest URL | `cravfted://`, loopback                    | live project  |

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
- [ ] Loopback fallback completes on the same three platforms.
- [ ] Same flow against Nest directly and against the Gateway URL.
- [ ] Emulator: Nest mints a custom token, Go exchanges it, ID token works on
      `GET /api/sync/events`.
- [ ] Refresh token survives restart via keychain.
- [ ] Measure: total time from click to signed in.
