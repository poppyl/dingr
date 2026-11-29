# Dingr verification map

This directory is the maintained source for verifying the user-facing behavior of Dingr. Read the index before driving the app, then use the matching feature file as the recipe.

## Baseline preconditions

- Launch Dingr with `.cursor/skills/verify-dingr/bin/launch`. Origin `http://127.0.0.1:3000` unless `VERIFY_DINGR_PORT` is set.
- `bin/doctor` reports `ok` and `/login` contains `Edinburgh Baseball`.
- `NEXT_PUBLIC_SUPABASE_URL` and `NEXT_PUBLIC_SUPABASE_ANON_KEY` are set. No `.env` is in git.
- One Next process per port. Do not drive an instance this run did not launch.
- Shared hosted Supabase: club data is shared. Use a second browser profile, not a second Next process, when two views are required.
- Seed login: `/dev-login` in development as `app@test.com`. Doctor fails closed if that user is missing (sign-in error on `/dev-login`).

## Driving conventions

- Start every recipe from the baseline state unless its preconditions say otherwise.
- Prefer ARIA roles and accessible names over CSS selectors or DOM position.
- Treat every command as literal.
- Drive the browser with Cursor computer-use against the origin. Do not add Playwright.
- Restore club data you created. Do not remove proof artifacts during cleanup.

## Proof and skip reporting

- Capture the user action and the resulting state, not only the final screen.
- UI proof includes a screenshot with `Edinburgh Baseball` or the screen heading visible.
- HTTP proof includes `curl` headers (`Location` for redirects).
- Persistence proof includes a read-only second view after reload.
- If doctor is `BLOCKED` for missing Supabase env, that is the result. Do not report a live pass.

## Feature entry contract

Each feature file starts with an H1 title and one paragraph describing the user-visible behavior. It then uses exactly four H2 sections in this order.

1. `Sub-features` lists short IDs with one line for each behavior.
2. `How to get to it (user POV)` lists every user entry point.
3. `Driving it with the browser` starts with `Preconditions:` and uses labeled bullets that pair each user action with an exact command and observable result.
4. `Gotchas` lists traps that can waste or invalidate a verification run.

Keep implementation details out of the map. Name only user paths, stable handles, required state, commands, and observable proof.

## Features

- [Login](./login.md) covers signed-out `/` to `/login`, `/dev-login` in development, and the seed user.
- [Schedule](./schedule.md) covers the signed-in list, admin fixtures without a team row, and training requested counts.
- [Lineup](./lineup.md) covers nine of ours, nine opponent names, and a save failure that does not wipe.
- [Scoring](./scoring.md) covers one session per game, refresh keeping count/runners/batter, and Scoring Mode.
