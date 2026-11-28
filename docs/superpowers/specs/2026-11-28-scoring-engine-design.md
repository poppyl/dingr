# Dingr scoring engine

Date: 2026-11-28

Own the live-scoring rules in a pure TypeScript module. The scoring UI records intent and persistence; the engine returns the next game state and a batting box from stored at-bats.

Approved in design review: architecture, components, data flow, error handling.

## Goal

Replace the inline rules in `src/app/score/[eventId]/[sessionId]/scoring-interface.tsx` with:

1. `applyPitch` — count, walk, hit-by-pitch, strikeout, foul-with-two-strikes
2. `applyPlay` — plate-appearance result, default runner movement, runs, RBI, outs, half-inning change
3. `boxScore` — batting line from completed at-bats

Walks and hit-by-pitch use force rules (a runner on second does not move on a walk). Hits keep the current automatic defaults (single = everyone one base, and so on).

## Non-goals

- Stolen bases, wild pitch / passed ball as runner movement, pickoffs
- Substitutions, designated hitter, extra innings, mercy, seven-inning length
- Pitching box (ERA, IP) — at-bats do not store a pitcher id
- Season leaderboards
- Retrosheet file export
- Wiring `runner-advancement-modal.tsx` (imported today, never rendered)
- New `base_states` writes (the UI already persists `pitches` and `at_bats` only)
- Retry queues, event-log rebuild, concurrent scorers

## Glossary

Use `GLOSSARY.md`: the calendar game is a **Fixture**. Storage tables stay `events` / `scoring_sessions`; do not rename them in this work.

Home team bats in the bottom of each inning. Away team bats in the top.

## Files

| Path | Role |
|---|---|
| `src/lib/scoring/types.ts` | `GameState`, pitch and play unions, box-score types |
| `src/lib/scoring/codes.ts` | Retrosheet-shaped aliases mapped 1:1 onto existing DB strings |
| `src/lib/scoring/state.ts` | `applyPitch`, `applyPlay` |
| `src/lib/scoring/box.ts` | `boxScore` |
| `src/lib/scoring/index.ts` | Public exports |
| `src/lib/scoring/state.test.ts` | Rule tests |
| `src/lib/scoring/box.test.ts` | Box-score tests |

`src/types/scoring.ts` stays the Supabase DTO layer (`PitchResult`, `AtBatResult`, `BaseState`). The engine uses those result strings, not a parallel enum.

Tests use the existing Vitest setup (`src/**/*.test.ts`, `npm test`).

## GameState

One object the UI holds in React and maps to the diamond / count display:

- `inning` (1-based), `isTopInning`
- `outs`, `balls`, `strikes`
- `homeScore`, `awayScore`
- `runnerFirst` / `runnerSecond` / `runnerThird`: `{ id, name, isOpponent } | null` (same shape as today)
- `homeBatterIndex`, `awayBatterIndex` (0–8, wrap with `% 9`)

Count lives on `GameState`, not as separate React fields, once the UI is wired.

## Codes

`codes.ts` is a lookup only. Rows in `pitches.result` and `at_bats.result` keep today’s values.

| DB `AtBatResult` | Alias |
|---|---|
| `walk` | BB |
| `hit_by_pitch` | HP |
| `strikeout_swinging` | K |
| `strikeout_looking` | K |
| `single` | S |
| `double` | D |
| `triple` | T |
| `home_run` | HR |
| `error` | E |
| `fielders_choice` | FC |
| `sacrifice_fly` | SF |
| `sacrifice_bunt` | SH |
| `groundout` / `flyout` / `lineout` / `popout` | GO / FO / LO / PO |
| `double_play` | DP |

Pitch DB values stay `ball`, `strike_called`, `strike_swinging`, `strike_foul`, `hit_by_pitch`. The UI currently sends `strike_looking`; map that to `strike_called` before `applyPitch` (same mapping already used on insert).

## applyPitch

```
applyPitch(state, pitch) -> { state, completed?: AtBatResult }
```

`pitch`: `ball` | `strike_called` | `strike_swinging` | `strike_foul` | `hit_by_pitch`

| Pitch | Count rule | Completes PA |
|---|---|---|
| `ball` at 3 balls | — | `walk` |
| `ball` otherwise | balls + 1 | no |
| `strike_called` or `strike_swinging` at 2 strikes | — | `strikeout_looking` or `strikeout_swinging` |
| those otherwise | strikes + 1 | no |
| `strike_foul` at 2 strikes | no change | no |
| `strike_foul` otherwise | strikes + 1 | no |
| `hit_by_pitch` | — | `hit_by_pitch` |

When a PA completes, the returned state is `applyPlay` of that result (walk, HBP, or K) so callers do not apply the play twice.

Unknown pitch: throw.

## applyPlay

```
applyPlay(state, result, batter) -> { state, runs, rbi }
```

`batter` is the runner record to place on a base when the batter reaches. `runs` is the number of scores on this play (including the batter on a home run). `rbi` equals `runs` except it is 0 on `error` and `fielders_choice`.

Then: reset balls and strikes to 0; advance the batting slot for the side that just hit (`homeBatterIndex` in the bottom, `awayBatterIndex` in the top).

### Runner defaults

**Walk / HBP (force only).** Batter to first. Occupied bases force forward only: first occupied → that runner to second; first and second occupied → those runners to second and third; bases loaded → runner on third scores. A runner on second with first empty does not move.

**Single.** Each runner +1 base; batter to first. Runner on third scores.

**Double.** Runners on second and third score; runner on first goes to third; batter to second.

**Triple.** All runners score; batter to third.

**Home run.** All runners and the batter score; bases empty.

**Strikeout looking/swinging, groundout, flyout, lineout, popout.** One out. Batter not on base. Other runners hold.

**Double play.** Two outs. Batter not on base. Other runners hold.

**Error, fielder’s choice.** Batter to first. Other runners hold.  
`shortcut: FC/error do not put another runner out or advance trailing runners; upgrade when the advancement modal is wired.`

**Sacrifice fly.** One out. Runner on third scores if present; other runners hold. Batter not on base.

**Sacrifice bunt.** One out. Runners hold. Batter not on base.  
`shortcut: sac bunt does not advance lead runners; upgrade when the advancement modal is wired.`

Unknown result: throw.

### Third out

If `outs + outsFromPlay >= 3`: outs = 0, all runners = null, balls = 0, strikes = 0. If it was the bottom, `inning += 1` and `isTopInning = true`. If it was the top, `isTopInning = false`. Runs that scored on the same play still count (walk-off is not special-cased).

Outs from play: 2 for `double_play`, 1 for any other out result listed above, 0 otherwise.

## boxScore

```
boxScore(atBats) -> BatterLine[]
```

Input: completed at-bats (`result !== 'in_progress'`), each with batter id, `result`, and `rbi`. Group by batter id.

| Stat | Rule |
|---|---|
| PA | every completed at-bat |
| BB | `walk` |
| HBP | `hit_by_pitch` |
| SF | `sacrifice_fly` |
| SH | `sacrifice_bunt` |
| AB | PA − (BB + HBP + SF + SH) |
| H | single + double + triple + home_run |
| 2B / 3B / HR | those results |
| K | strikeout_swinging + strikeout_looking |
| RBI | sum of `rbi` |
| AVG | H / AB, or null if AB = 0 |
| OBP | (H + BB + HBP) / (AB + BB + HBP + SF), or null if denominator 0 |
| SLG | (1B + 2×2B + 3×3B + 4×HR) / AB, or null if AB = 0 |

`error` and `fielders_choice` are at-bats, not hits. `double_play`, groundout, flyout, lineout, popout are at-bats, not hits.

This slice does not add a box-score page. `boxScore` is a tested function the UI can call later.

## Data flow

1. User tap
2. UI snapshot for undo (unchanged)
3. `applyPitch` or `applyPlay`
4. `setState` immediately
5. Write `pitches` / `at_bats` unless demo mode

The engine does not import Supabase or React.

Box score is a read of stored at-bats, not a projection of undo snapshots.

## Errors

- Engine throw = programmer error (unknown pitch/result). Tests cover it. The UI must only send known unions.
- Supabase failure after a successful engine call: keep the on-screen state, toast as today, undo still restores the snapshot. No two-phase commit.
- No lineup, session, or auth checks in the engine.

## UI wiring

`recordPitch` and `completeAtBat` call the engine, then persist. `handleFieldLocationSelect` still chooses spray coordinates, then `applyPlay` (RBI comes from the engine, not the current runner-count heuristic). Quick walk / quick strikeout go through `applyPlay`.

Undo stays snapshot-based in the component.

## Tests

`state.test.ts`:

- 3-0 ball completes as walk
- 2-strike foul leaves strikes at 2
- called strike at 2 strikes completes as `strikeout_looking`
- walk with only second occupied does not move that runner
- bases-loaded walk scores one; RBI 1
- home run with two on scores 3
- third out clears runners and flips the half-inning
- third out in the bottom increments `inning`

`box.test.ts`:

- SF is PA not AB
- walk is not an at-bat
- AVG / OBP / SLG on a mixed line (hit, walk, SF)

No component tests of `scoring-interface.tsx` in this slice.

## Implementation order

1. Types, codes, `applyPitch`, `applyPlay`, tests
2. `boxScore` + tests
3. Wire `scoring-interface.tsx`; delete the inlined count / out / `advanceRunners` logic
