# Phase 1 — Desktop sign-in

Goal: a desktop user signs in with the same Firebase account as the web app,
through the system browser, and stays signed in across restarts.

Status:

| Part                                   | State                                            |
| -------------------------------------- | ------------------------------------------------ |
| Nest handoff endpoints + table         | **Done** (`apps/nest/src/auth/desktop-handoff/`) |
| Gateway policy + runtime SA `signBlob` | **Done in code**, not deployed                   |
| Web `/auth/desktop` page               | Next                                             |
| Desktop Go auth service + keychain     | Next                                             |
| Wails protocol + single instance       | Next                                             |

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
- `FirebaseAdminService.createCustomToken({ uid })` added.
- Tests: `desktop-handoff.spec.ts` (PKCE vs Web Crypto, allowlist cases) and
  `test/auth/desktop-handoff.e2e-spec.ts` (direct and Gateway topologies,
  wrong verifier, reuse, redirect binding, expiry, hash-only storage, ban).

### Infra (`infra/gcp`) — done in code, not deployed

- `nest-api.ts`: `NestSignsCustomTokens` grants the runtime SA
  `roles/iam.serviceAccountTokenCreator` **on itself** so ADC can `signBlob`.
  The emulator needs nothing.
- `gateway/openapi/policy.ts`: `post /api/auth/desktop/token` is public at the
  Gateway (desktop has no Firebase token yet). `code` stays Firebase-secured.

### Web (`apps/web/src/routes/auth/desktop.tsx`)

- Validate `challenge`, `state`, `redirect` with Zod. Do not pass `redirect`
  through `sanitizeReturnTo`; compare it to a client allowlist and let Nest
  enforce the real one.
- If signed out, run the normal sign-in, then come back here (`returnTo`).
- Show "Open CraVfted desktop?" with the account email and a button. On click,
  mint the code and `window.location.assign(redirect + "?code&state")`.
- For a loopback redirect the browser hits the desktop's local listener, which
  answers with a small "You can close this tab" page.

### Desktop Go (`apps/desktop/auth/`)

- `AuthService` bound to Wails: `StartSignIn()`, `SignOut()`, `GetIdToken(force)`,
  `Session()`; emits `auth:changed`.
- PKCE + state generated in Go; open the browser with `app.Browser.OpenURL`.
- Two callback receivers behind one interface; the rest of the flow is shared:
  - **Deep link:** `ApplicationLaunchedWithUrl` **and**
    `SingleInstance.OnSecondInstanceLaunch` (Linux/Windows start a second
    process for each URL open).
  - **Loopback:** listen on `127.0.0.1:0` for a single request to
    `/auth/callback`, then close. Time out after 5 minutes.
- Choosing: use the deep link where the scheme is registered; use loopback
  when it is not (unpackaged `wails3 dev`, Linux without a `.desktop` entry,
  locked-down machines) or after a deep-link attempt times out. A setting can
  force loopback for devices where deep links misbehave.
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
