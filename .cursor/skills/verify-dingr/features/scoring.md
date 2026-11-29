# Scoring

Score Game reuses one in-progress session for the fixture. Refresh keeps balls, strikes, runners, and the current batter. Scoring Mode buttons record pitches.

## Sub-features

- `one-session` Score Game opens the existing `in_progress` session, not a new blank first inning.
- `refresh-count` reload keeps the count and batter.
- `scoring-mode` `Scoring Mode` exposes pitch buttons (`In` is availability, not scoring).

## How to get to it (user POV)

- From a fixture with a lineup, choose Score Game.
- Open `/score/[eventId]`, which must land on `/score/[eventId]/[sessionId]`.

## Driving it with the browser

Preconditions:

- `bin/doctor` reports `ok`.
- Signed in as a coach who can score that team.
- Lineup for the fixture exists (see lineup.md).

- **Open Score Game.** Go to `http://127.0.0.1:3000/score/<eventId>`. Land on one session URL. Note `sessionId`.
- **Record two balls.** Enter Scoring Mode. Record two balls. Count shows 2–0. Screenshot `scoring-two-balls.png`.
- **Reload.** Refresh the same URL. Still 2–0 with the same batter. Screenshot `scoring-after-reload.png`.
- **Second view.** In a second browser profile, open Score Game for the same event. Land on the same `sessionId`, not a blank first inning.

## Gotchas

- A session keyed only to the current user creates a second book. Same `eventId` must reuse `in_progress`.
- React state for balls/strikes/runners is not proof. Reload is the proof.
- Do not double-drive one Next process. Use a second browser profile for the second scorer.
