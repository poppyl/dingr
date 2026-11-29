# Schedule

A signed-in person sees the club schedule. A club admin or club coach sees team fixtures even with no `team_members` row. A training card counts requested slots as well as assigned.

## Sub-features

- `schedule-list` signed-in `/schedule` lists fixtures.
- `admin-all-teams` club admin with no team membership still sees a team fixture.
- `training-requested` a training card includes `requested` in the slot count, not only `confirmed`.

## How to get to it (user POV)

- Sign in, then open Schedule in the nav or `/schedule`.
- Open one training from the list (`/schedule/[id]`).

## Driving it with the browser

Preconditions:

- `bin/doctor` reports `ok`.
- Signed in as the seed user via `/dev-login`.
- At least one team fixture and one training exist in the shared club, or create them as admin then delete after proof.

- **Open schedule.** Go to `http://127.0.0.1:3000/schedule`. Fixture cards are visible. Screenshot `schedule-list.png`.
- **Admin without team row.** Use a club admin who is not in `team_members` for that team. The team fixture still appears. Do not accept an empty list as proof for that person.
- **Training count.** Open a training. Add or observe a `requested` slot. The card count includes it. Screenshot `training-requested.png`.
- **Proof.** Reload `/schedule`. The same fixtures remain. Second view after reload.

## Gotchas

- An empty `in.()` team filter hides every fixture. If the list is empty for an admin, that is a fail, not "no games this week".
- `confirmed` alone under-counts. Check a row whose status is `requested`.
- Dates on bulk create use local Y-M-D. A May Sunday in BST must not land on Saturday.
