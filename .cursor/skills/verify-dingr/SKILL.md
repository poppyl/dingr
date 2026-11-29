---
name: verify-dingr
description: Launch, doctor, and drive Dingr in the browser. Use when proving login, schedule, lineup, or live scoring after a product change. Do not invent a Playwright harness.
---

# verify-dingr

Project-local control skill. Output is for the next agent, not a human. Read the matching `features/*.md` file before clicking.

There is one shared hosted Supabase. Two verify runs must not share a browser profile. They will share club data. Never double-drive one Next process.

## Launch

Repo root. Env: `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` (not in git). Port: `VERIFY_DINGR_PORT` default `3000`. Origin: `http://127.0.0.1:$PORT`.

```bash
chmod +x .cursor/skills/verify-dingr/bin/*
.cursor/skills/verify-dingr/bin/launch
```

Ready means `/login` returns 200 and the heading `Edinburgh Baseball` is visible. Port 3000 answering is not enough.

If `/login` already shows `Edinburgh Baseball` on that port (the env `start` script often owns 3000), Launch reuses it and writes `reused` to the pidfile. Do not start a second `npm run dev`. If Launch started its own process and the pidfile already names a live pid, it exits `BLOCKED`. Run Cleanup first. Cleanup never kills a reused env server.

`/dev-login` exists only for local verify (`NODE_ENV=development`). It signs in as the seeded `app@test.com` user. Production must not serve it. Do not use Google or OTP for the seed path.

## Doctor

```bash
.cursor/skills/verify-dingr/bin/doctor
```

Fails closed (`BLOCKED`) when:

- Supabase env is missing
- pidfile is missing or the pid is dead
- `/login` does not contain `Edinburgh Baseball`

If doctor is `BLOCKED` for missing env, record that and stop. Do not invent a mock login.

## Drive

Use Cursor browser / computer-use against `http://127.0.0.1:$PORT`. Do not add Playwright.

Prefer ARIA names already in the UI: `In`, `Maybe`, `Out`, `Scoring Mode`, `Save Our Lineup`.

Recipes: `features/README.md`. Drive only the feature the change touched.

Signed-out HTTP (no browser):

```bash
VERIFY_DINGR_EVIDENCE=/opt/cursor/artifacts/verify-dingr .cursor/skills/verify-dingr/bin/curl-login
```

Seed sign-in: open `/dev-login` while `NODE_ENV=development`. After PR-A, signed-out `/` must redirect to `/login`, not `/dev-login`.

Two verify runs: different browser profiles. Same club data. Do not mutate another run's fixture.

## Evidence

Write under `/opt/cursor/artifacts/verify-dingr/` (or `VERIFY_DINGR_EVIDENCE`). Keep screenshots, `curl -I` headers, and a second view after reload when persistence is the claim.

Cleanup must not delete this directory.

## Cleanup

```bash
.cursor/skills/verify-dingr/bin/cleanup
```

Stops only the pid in `/tmp/verify-dingr-$PORT.pid`. Leaves evidence on disk.

## Helpers

| File | Job |
|---|---|
| `bin/launch` | One Next process. Refuses if already running. |
| `bin/doctor` | Env + pid + `/login` heading. |
| `bin/cleanup` | Kill that pid. Keep evidence. |
| `bin/curl-login` | Signed-out `/` and `/login` headers into evidence. |
