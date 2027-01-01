# Firebase

Single runbook for Auth, Analytics, Hosting rewrite rules, and how the server uses
Firebase. **Deploy order** (server, Gateway URL, web `VITE_NEST_API_URL`, GitHub
secrets) lives in [Deployment](deployment.md).

Firebase is the only product identity. The browser session is Firebase; the server
never owns login. Postgres still owns application `user.id`, roles, bans,
entitlements, and credits. Custom claims are a compact projection of that SQL
state, not a second source of truth.

Status: Firebase-only auth is implemented and in production (web on Hosting,
the API behind API Gateway). Production changes still need explicit approval; see
[Deployment](deployment.md).

## Topology

```text
Direct/local:
Browser → Firebase Auth → Go server (verify Firebase ID token) → Postgres

Gateway:
Browser → Firebase Auth → API Gateway (Firebase JWT)
        → Cloud Run/Go server (Google backend IAM + account checks) → Postgres
```

- Browser `Authorization` on local/direct calls is `Bearer <Firebase ID token>`.
- Behind API Gateway, `Authorization` is a Google backend ID token.
  `X-Apigateway-Api-Userinfo` holds gateway-validated Firebase claims (base64url).
  The server checks `GATEWAY_BACKEND_AUDIENCE` and `GATEWAY_SERVICE_ACCOUNT_EMAIL`
  before parsing user info. User info alone is never trusted.
- Gateway checks signature, issuer, audience, and expiry. It does **not**
  authorize premium, waitlist, ban, or admin. The server and Postgres do.
- Public routes remove every identity header, the forwarded one included, before
  they run. Nobody is signed in there.
- Web config (`apiKey`, `authDomain`, …) is public. Never commit Admin JSON,
  OAuth secrets, database URLs, or deploy secrets.

Project ID in this repo: **`mkulima-mdogo-92c1b`**. `.firebaserc` `default` and
`apps/web/src/lib/firebase/config.ts` `projectId` must stay the same ID.

## Files

| Path                                     | Role                                                        |
| ---------------------------------------- | ----------------------------------------------------------- |
| `firebase.json`                          | Auth providers, Hosting `public`/`rewrites`, emulator ports |
| `.firebaserc`                            | CLI project ID                                              |
| `apps/web/src/lib/firebase/`             | App, Auth SDK, Analytics SDK, public config                 |
| `apps/web/src/services/auth/`            | `authService` singleton; Firebase session is the viewer     |
| `apps/web/src/lib/env/client-env.ts`     | Validated `VITE_*`                                          |
| `apps/go-api/internal/{auth,account}`    | Token check, identity map                                   |
| `apps/go-api/internal/{claims,firebase}` | Claims outbox, calls to Google                              |

There is no `VITE_AUTH_PROVIDER` / `AUTH_PROVIDER` switch.

## Client session

`AuthService` is Firebase-only. `useViewer` reads that snapshot. Login does not
call the server. The server receives the ID token on product APIs
(waitlist, sync, admin).

| Operation                  | Contract                                        |
| -------------------------- | ----------------------------------------------- |
| `getSnapshot` / `observe`  | `loading` / `authenticated` / `unauthenticated` |
| Password and OAuth sign-in | Named inputs; popup OAuth; normalized errors    |
| `getIdToken`               | Fresh bearer or `null`; never in SSR HTML       |
| `refreshClaims`            | Force refresh after entitlement changes         |

GitHub sign-in or **Connect GitHub** also returns a GitHub access token. The page
keeps it in this browser (`services/github/token-store.ts`), calls
`api.github.com` with it directly, and drops it on sign-out. It asks for no extra
scope, so it sees public repositories only. The server never receives it.

Remaining client work: coordinated account deletion; retry only on token-expiry
failures.

## Server identity and claims

- Map `(firebase, uid)` → stable `user.id`. Never treat the Firebase UID as the
  Postgres ID. New subjects create a user; email collisions fail closed with
  `IDENTITY_LINK_REQUIRED` (no auto-link).
- Better Auth is gone. There is nothing to import.
- Merge claims before storing them, stay under 1,000 bytes, deliver through the
  `auth_claim_outbox` table (`apps/go-api/internal/claims`). A failed delivery is
  tried again on the user's next `/api/sync/access`. SQL remains authoritative
  for balances and expiry.

Claim projection v1:

```json
{
  "entitlements": ["premium"],
  "premium": { "source": "waitlist", "tier": "pro" },
  "waitlist": true,
  "creditsAvailable": true,
  "claimVersion": 1,
  "appRole": null
}
```

Free users: `entitlements: []`, `premium: null`, `creditsAvailable: false`.
`creditsAvailable` is a UX hint; the server checks SQL before paid work. Never put
balances, ledger rows, or prices in the token.

Admin user list/detail, ban↔Firebase disable, and claim editors are still
incomplete. Postgres already holds bans and roles. Do not add Admin JSON to the
repo; Cloud Run uses ADC.

## Letting the server act in Firebase (once)

Two things need rights inside the Firebase project: signing desktop sign-in
tokens and storing claims. The server runs in another Google Cloud project
(`cravfted`), and Firebase refuses tokens signed by an account from outside its
own project. So the Go server borrows an account that lives inside it. Until this
is done, desktop sign-in answers 503 `CUSTOM_TOKEN_UNAVAILABLE` and claims wait in
`auth_claim_outbox` as `failed`.

Run once, signed in to `gcloud` as an owner of both projects:

```bash
gcloud iam service-accounts create cravfted-auth --project mkulima-mdogo-92c1b --display-name "CraVfted server"
```

```bash
gcloud projects add-iam-policy-binding mkulima-mdogo-92c1b --member "serviceAccount:cravfted-auth@mkulima-mdogo-92c1b.iam.gserviceaccount.com" --role roles/firebaseauth.admin --condition None
```

```bash
gcloud iam service-accounts add-iam-policy-binding cravfted-auth@mkulima-mdogo-92c1b.iam.gserviceaccount.com --project mkulima-mdogo-92c1b --role roles/iam.serviceAccountTokenCreator --member "serviceAccount:$(gcloud run services describe cravfted-sync --project cravfted --region europe-west3 --format 'value(spec.template.spec.serviceAccountName)')"
```

The address is `FIREBASE_SERVICE_ACCOUNT_EMAIL` in `infra/gcp/src/gateway/names.ts`.
No key file is created. Locally, use the Auth Emulator, or point
`GOOGLE_APPLICATION_CREDENTIALS` at a key file outside the repo.

## Project and Console

1. Open [Firebase Console](https://console.firebase.google.com/) for
   `mkulima-mdogo-92c1b` (or change `.firebaserc` and `config.ts` together).
2. Add a **Web** app. Copy `apiKey`, `authDomain`, `projectId`, `storageBucket`,
   `messagingSenderId`, `appId`, optional `measurementId` into
   `apps/web/src/lib/firebase/config.ts`.
3. CLI once:

   ```bash
   npm install -g firebase-tools
   firebase login
   firebase use mkulima-mdogo-92c1b
   ```

4. Authentication → Sign-in method:

   - [ ] Email/Password
   - [ ] Google (Web client + consent screen; handler is
         `https://<authDomain>/__/auth/handler`)
   - [ ] GitHub (Console-only; same callback URL on the GitHub OAuth app)
   - [ ] Authorized domains: production origin, previews, and `localhost` if
         local work uses the live project. Every origin that serves
         `/auth/action` must be listed.
   - [ ] Templates: password-reset and verify-email continue URL
         `<web-origin>/auth/action`.

`firebase.json` declares `emailPassword` and `googleSignIn`. Add a real
`supportEmail` before `firebase deploy --only auth`. That command hits Google’s
provisioning API (no emulator). Keep it out of Turbo/tests. CI uses ADC or a
least-privilege service account, never a JSON key in git.

## Local emulator

```bash
firebase emulators:start --only auth
```

Auth `9099`, Emulator UI `1099`, hub `4400`. No `firebase login` required.

`apps/web/.env`:

```ini
VITE_NEST_API_URL=http://localhost:5040
VITE_FIREBASE_AUTH_EMULATOR_HOST=127.0.0.1:9099
```

Restart `pnpm --dir apps/web dev` after changing `VITE_*`. Leave the emulator
host unset to use the live project. The server's
`FIREBASE_AUTH_EMULATOR_HOST` is
local-only and must be empty in production.

Seed users in the Emulator UI or REST (`/identitytoolkit.googleapis.com/v1`,
omit `/projects/<id>/`). GitHub in the emulator accepts a fake `id_token`, not
a raw `access_token`. `continueUrl` domains are not validated locally.

`pnpm --filter web test` uses fakes and never talks to live Firebase.

## Analytics

Consent-gated GA4 on the shared Firebase app. No Admin credential.

- Production builds: on by default, still requires the cookie banner.
- Dev/E2E: off unless `VITE_FIREBASE_ANALYTICS_ENABLED=true`.
- Events: `page_view` (`page_path`, `page_location`); `setUserId` with the
  Firebase uid (cleared on sign-out); `app_error` volume only (scrubbed, no
  stacks). Sentry remains crash reporting.
- Register `screen_name`, `error_type`, `error_msg` as GA4 custom definitions
  if you want breakdowns.

See `apps/web/src/modules/analytics/` and `apps/web/src/lib/firebase/analytics.ts`.

## Hosting rewrite (must-ship)

`firebase.json` `hosting.public` is repo-relative `apps/web/.output/public`.
Rewrites **must** target `/spa-shell/index.html`, not `/index.html` (that file
is the prerendered landing page; hydrating it on `/dashboard` throws React
#418). Hosting also sends `Cross-Origin-Opener-Policy: same-origin-allow-popups`
so Google/GitHub popups can return the session.

Prerendered: `/`, `/privacy`, `/terms`. Everything else is the SPA shell.
Commands to build and publish are in [Deployment](deployment.md).

## Troubleshooting

| Symptom                              | Fix                                                                  |
| ------------------------------------ | -------------------------------------------------------------------- |
| `Failed to authenticate` on deploy   | `firebase login` or CI ADC; nothing was pushed                       |
| SPA shows landing / React #418       | Rewrite → `/spa-shell/index.html`                                    |
| Deployed app calls `localhost:5040`  | Bundle inlined local `.env`; rebuild with public `VITE_NEST_API_URL` |
| COOP / popup closes immediately      | Hosting `same-origin-allow-popups`; no proxy `same-origin`           |
| Action link rejected                 | Add origin to Authorized domains                                     |
| GitHub fails, Google works           | GitHub OAuth callback exactly `https://<authDomain>/__/auth/handler` |
| `.env` ignored                       | Restart Vite; `VITE_*` is compile-time                               |
| Raw `Firebase: Error (auth/…)` toast | Map SDK `code` via `authErrorMessage`                                |
| Emulator `404` on `accounts:*`       | Drop `/projects/<id>/` from the REST path                            |

## Sources

- [Custom claims](https://firebase.google.com/docs/auth/admin/custom-claims)
- [ID-token verification](https://firebase.google.com/docs/auth/admin/verify-id-tokens)
- [API Gateway Firebase auth](https://docs.cloud.google.com/api-gateway/docs/authenticating-users-firebase)
