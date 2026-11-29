# Login

Signed-out visitors land on `/login` with the heading `Edinburgh Baseball`. Local verify may sign in as the seeded `app@test.com` user via `/dev-login` in development only.

## Sub-features

- `login-gate` signed-out `/` redirects to `/login`.
- `login-heading` `/login` shows `Edinburgh Baseball` and `Sign in to your account`.
- `dev-login` `/dev-login` auto-signs in only when `NODE_ENV=development`.
- `prod-dev-login` production `/dev-login` does not auto-sign-in (404 or `/login`).

## How to get to it (user POV)

- Open `/` while signed out.
- Open `/login` while signed out.
- Open `/dev-login` on a local `npm run dev` instance.

## Driving it with the browser

Preconditions:

- `bin/doctor` reports `ok`.
- Browser has no Dingr session cookies (signed out).
- Evidence dir `/opt/cursor/artifacts/verify-dingr` exists or will be created.

- **HTTP login page.** Fetch `/login`. Run `VERIFY_DINGR_EVIDENCE=/opt/cursor/artifacts/verify-dingr .cursor/skills/verify-dingr/bin/curl-login`. Status 200 and body contain `Edinburgh Baseball`.
- **HTTP root redirect.** Inspect `root-redirect.txt`. `Location` is `/login` (after PR-A). Until PR-A it may still be `/dev-login`; record the actual header.
- **Open login in the browser.** Go to `http://127.0.0.1:3000/login`. The heading `Edinburgh Baseball` is visible. Screenshot `login.png`.
- **Seed sign-in.** Go to `http://127.0.0.1:3000/dev-login`. After load, the app is signed in as `app@test.com` (schedule or home, not the login form). Screenshot `dev-login.png`. If the page errors, doctor is `BLOCKED` for missing seed user.
- **Proof.** Keep `login-headers.txt`, `root-redirect.txt`, `login.png`. Cleanup must not delete them.

## Gotchas

- Google and OTP are not required for the seed path. Do not start an OAuth dance.
- Until PR-A, middleware sends signed-out `/` to `/dev-login`. Drive `/login` by URL. After PR-A, `/` must go to `/login`.
- `/dev-login` must stay development-only. A production build that auto-signs in as `app@test.com` is a fail.
- Two verify runs must not share a browser profile. They share club data.
