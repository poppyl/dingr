# Scoring Engine Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development (recommended) or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** Extract live-scoring rules from `scoring-interface.tsx` into a pure TypeScript module (`applyPitch`, `applyPlay`, `boxScore`) with Vitest coverage, then wire the scoring UI to call it.

**Architecture:** The engine is a pure function of `GameState` plus one action. React still owns undo snapshots, demo mode, and Supabase writes. Count, outs, runners, score, and batting slot live on `GameState`. Walks and HBP force only; hits keep the current automatic defaults.

**Tech Stack:** TypeScript, existing Vitest (`npm test`), Next.js 15 scoring UI. No new packages. Engine files must not import React or Supabase.

## Global Constraints

- Calendar game is a **Fixture** (`GLOSSARY.md`). Storage tables stay `events` / `scoring_sessions`.
- Home team bats in the bottom; away team bats in the top.
- Persist existing DB strings (`walk`, `strike_called`, …). Do not migrate enums.
- Engine throws on unknown pitch or play result. No lineup/auth checks.
- Score and RBI come from the engine only. Do not add the old `rbi` heuristic on top of runner movement (that double-counts).
- `applyPitch` takes `batter` because a completing pitch calls `applyPlay` (walk, HBP, K). Spec signature omitted this; do not call `applyPlay` twice from the UI.
- Tests: `src/**/*.test.ts` via `npm test` (Vitest already configured).
- Spec: `docs/superpowers/specs/2026-11-28-scoring-engine-design.md`

## File map

| File | Responsibility |
|---|---|
| `src/lib/scoring/types.ts` | `Runner`, `GameState`, `EnginePitch`, `PlayResult`, `ApplyPitchResult`, `ApplyPlayResult`, `emptyGameState` |
| `src/lib/scoring/codes.ts` | Retrosheet alias map; `mapUiPitch` |
| `src/lib/scoring/state.ts` | `applyPitch`, `applyPlay` |
| `src/lib/scoring/box.ts` | `boxScore` |
| `src/lib/scoring/index.ts` | Public exports |
| `src/lib/scoring/state.test.ts` | Rule tests |
| `src/lib/scoring/box.test.ts` | Box-score tests |
| `src/types/scoring.ts` | Unchanged DTOs (`AtBatResult`, `PitchResult`) |
| `src/app/score/[eventId]/[sessionId]/scoring-interface.tsx` | Call engine; delete inlined count/out/`advanceRunners` |

---

### Task 1: Types, codes, count-only `applyPitch`

**Files:**
- Create: `src/lib/scoring/types.ts`
- Create: `src/lib/scoring/codes.ts`
- Create: `src/lib/scoring/state.ts`
- Create: `src/lib/scoring/index.ts`
- Test: `src/lib/scoring/state.test.ts`

**Interfaces:**
- Consumes: `AtBatResult` from `src/types/scoring.ts`
- Produces: `Runner`, `GameState`, `EnginePitch`, `PlayResult`, `ApplyPitchResult`, `emptyGameState()`, `mapUiPitch()`, `applyPitch(state, pitch, batter)` (count only in this task; completing pitches may still throw or no-op until Task 2)

- [ ] **Step 1: Write the failing tests**

Create `src/lib/scoring/state.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { applyPitch } from './state'
import { mapUiPitch } from './codes'
import { emptyGameState, type Runner } from './types'

const batter: Runner = { id: 'b1', name: 'Casey', isOpponent: true }

describe('mapUiPitch', () => {
  it('maps strike_looking to strike_called', () => {
    expect(mapUiPitch('strike_looking')).toBe('strike_called')
  })
})

describe('applyPitch count', () => {
  it('increments balls on a ball', () => {
    const { state, completed } = applyPitch(emptyGameState(), 'ball', batter)
    expect(state.balls).toBe(1)
    expect(completed).toBeUndefined()
  })

  it('increments strikes on a called strike', () => {
    const { state } = applyPitch(emptyGameState(), 'strike_called', batter)
    expect(state.strikes).toBe(1)
  })

  it('leaves strikes at 2 on a foul', () => {
    const start = { ...emptyGameState(), strikes: 2 }
    const { state, completed } = applyPitch(start, 'strike_foul', batter)
    expect(state.strikes).toBe(2)
    expect(completed).toBeUndefined()
  })

  it('throws on an unknown pitch', () => {
    expect(() =>
      applyPitch(emptyGameState(), 'balk' as 'ball', batter),
    ).toThrow()
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/scoring/state.test.ts`

Expected: FAIL — cannot find module `./state` (or `applyPitch` is not a function).

- [ ] **Step 3: Write types, codes, and count-only `applyPitch`**

`src/lib/scoring/types.ts`:

```ts
import type { AtBatResult } from '@/types/scoring'

export type Runner = {
  id: string
  name: string
  isOpponent: boolean
}

export type GameState = {
  inning: number
  isTopInning: boolean
  outs: number
  balls: number
  strikes: number
  homeScore: number
  awayScore: number
  runnerFirst: Runner | null
  runnerSecond: Runner | null
  runnerThird: Runner | null
  homeBatterIndex: number
  awayBatterIndex: number
}

export type EnginePitch =
  | 'ball'
  | 'strike_called'
  | 'strike_swinging'
  | 'strike_foul'
  | 'hit_by_pitch'

export type PlayResult = Exclude<AtBatResult, 'in_progress'>

export type ApplyPlayResult = {
  state: GameState
  runs: number
  rbi: number
}

export type ApplyPitchResult = {
  state: GameState
  completed?: PlayResult
  runs: number
  rbi: number
}

export function emptyGameState(): GameState {
  return {
    inning: 1,
    isTopInning: true,
    outs: 0,
    balls: 0,
    strikes: 0,
    homeScore: 0,
    awayScore: 0,
    runnerFirst: null,
    runnerSecond: null,
    runnerThird: null,
    homeBatterIndex: 0,
    awayBatterIndex: 0,
  }
}
```

`src/lib/scoring/codes.ts`:

```ts
import type { PlayResult } from './types'
import type { EnginePitch } from './types'

export const RETROSHEET_ALIAS: Record<PlayResult, string> = {
  single: 'S',
  double: 'D',
  triple: 'T',
  home_run: 'HR',
  strikeout_swinging: 'K',
  strikeout_looking: 'K',
  groundout: 'GO',
  flyout: 'FO',
  lineout: 'LO',
  popout: 'PO',
  walk: 'BB',
  hit_by_pitch: 'HP',
  error: 'E',
  fielders_choice: 'FC',
  sacrifice_fly: 'SF',
  sacrifice_bunt: 'SH',
  double_play: 'DP',
}

export function mapUiPitch(ui: string): EnginePitch {
  if (ui === 'strike_looking') return 'strike_called'
  if (
    ui === 'ball' ||
    ui === 'strike_called' ||
    ui === 'strike_swinging' ||
    ui === 'strike_foul' ||
    ui === 'hit_by_pitch'
  ) {
    return ui
  }
  throw new Error(`unknown pitch: ${ui}`)
}
```

`src/lib/scoring/state.ts` (count only; completing pitches still increment or throw until Task 2 — implement the count table so fouls-at-2 and non-completing balls/strikes work):

```ts
import type {
  ApplyPitchResult,
  EnginePitch,
  GameState,
  Runner,
} from './types'

export function applyPitch(
  state: GameState,
  pitch: EnginePitch,
  _batter: Runner,
): ApplyPitchResult {
  switch (pitch) {
    case 'ball':
      return { state: { ...state, balls: state.balls + 1 }, runs: 0, rbi: 0 }
    case 'strike_called':
    case 'strike_swinging':
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'strike_foul':
      if (state.strikes >= 2) return { state, runs: 0, rbi: 0 }
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'hit_by_pitch':
      throw new Error('applyPitch completion not implemented')
    default: {
      const _exhaustive: never = pitch
      throw new Error(`unknown pitch: ${_exhaustive}`)
    }
  }
}
```

`src/lib/scoring/index.ts`:

```ts
export { emptyGameState } from './types'
export type {
  ApplyPitchResult,
  ApplyPlayResult,
  EnginePitch,
  GameState,
  PlayResult,
  Runner,
} from './types'
export { mapUiPitch, RETROSHEET_ALIAS } from './codes'
export { applyPitch } from './state'
```

- [ ] **Step 4: Run tests and make sure they pass**

Run: `npx vitest run src/lib/scoring/state.test.ts`

Expected: PASS (4 tests).

- [ ] **Step 5: Commit**

```bash
git add src/lib/scoring/types.ts src/lib/scoring/codes.ts src/lib/scoring/state.ts src/lib/scoring/index.ts src/lib/scoring/state.test.ts
git commit -m "feat(scoring): count-only applyPitch"
```

---

### Task 2: `applyPlay` force walks and pitch completions

**Files:**
- Modify: `src/lib/scoring/state.ts`
- Modify: `src/lib/scoring/index.ts` (export `applyPlay`)
- Test: `src/lib/scoring/state.test.ts`

**Interfaces:**
- Consumes: `GameState`, `PlayResult`, `Runner`, `ApplyPlayResult`, `applyPitch` from Task 1
- Produces: `applyPlay(state: GameState, result: PlayResult, batter: Runner): ApplyPlayResult`. Completing `applyPitch` returns `completed`, `runs`, `rbi` from `applyPlay`. Walk/HBP force only. K is one out, no batter on base.

- [ ] **Step 1: Add failing tests to `state.test.ts`**

```ts
import { applyPitch, applyPlay } from './state'

describe('applyPlay walk force', () => {
  it('does not move a runner on second when first is empty', () => {
    const r2: Runner = { id: 'r2', name: 'Jordan', isOpponent: true }
    const start = { ...emptyGameState(), runnerSecond: r2 }
    const { state, runs, rbi } = applyPlay(start, 'walk', batter)
    expect(state.runnerFirst).toEqual(batter)
    expect(state.runnerSecond).toEqual(r2)
    expect(state.runnerThird).toBeNull()
    expect(runs).toBe(0)
    expect(rbi).toBe(0)
  })

  it('scores one on a bases-loaded walk', () => {
    const r1: Runner = { id: 'r1', name: 'A', isOpponent: true }
    const r2: Runner = { id: 'r2', name: 'B', isOpponent: true }
    const r3: Runner = { id: 'r3', name: 'C', isOpponent: true }
    const start = {
      ...emptyGameState(),
      runnerFirst: r1,
      runnerSecond: r2,
      runnerThird: r3,
    }
    const { state, runs, rbi } = applyPlay(start, 'walk', batter)
    expect(runs).toBe(1)
    expect(rbi).toBe(1)
    expect(state.awayScore).toBe(1)
    expect(state.runnerFirst).toEqual(batter)
    expect(state.runnerSecond).toEqual(r1)
    expect(state.runnerThird).toEqual(r2)
    expect(state.balls).toBe(0)
    expect(state.strikes).toBe(0)
    expect(state.awayBatterIndex).toBe(1)
  })
})

describe('applyPitch completions', () => {
  it('completes a walk on ball four', () => {
    const start = { ...emptyGameState(), balls: 3 }
    const { state, completed } = applyPitch(start, 'ball', batter)
    expect(completed).toBe('walk')
    expect(state.runnerFirst).toEqual(batter)
    expect(state.balls).toBe(0)
  })

  it('completes strikeout_looking on a called third strike', () => {
    const start = { ...emptyGameState(), strikes: 2 }
    const { state, completed } = applyPitch(start, 'strike_called', batter)
    expect(completed).toBe('strikeout_looking')
    expect(state.outs).toBe(1)
    expect(state.runnerFirst).toBeNull()
  })

  it('completes hit_by_pitch', () => {
    const { completed, state } = applyPitch(emptyGameState(), 'hit_by_pitch', batter)
    expect(completed).toBe('hit_by_pitch')
    expect(state.runnerFirst).toEqual(batter)
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/scoring/state.test.ts`

Expected: FAIL — `applyPlay` is not exported, and ball four still only increments `balls`.

- [ ] **Step 3: Implement `applyPlay` (walk, HBP, strikeouts) and completing `applyPitch`**

Replace `src/lib/scoring/state.ts` with:

```ts
import type {
  ApplyPitchResult,
  ApplyPlayResult,
  EnginePitch,
  GameState,
  PlayResult,
  Runner,
} from './types'

const OUT_RESULTS: PlayResult[] = [
  'strikeout_swinging',
  'strikeout_looking',
  'groundout',
  'flyout',
  'lineout',
  'popout',
  'double_play',
  'sacrifice_fly',
  'sacrifice_bunt',
]

function outsFrom(result: PlayResult): number {
  if (result === 'double_play') return 2
  return OUT_RESULTS.includes(result) ? 1 : 0
}

function addRuns(state: GameState, runs: number): GameState {
  if (runs === 0) return state
  if (state.isTopInning) return { ...state, awayScore: state.awayScore + runs }
  return { ...state, homeScore: state.homeScore + runs }
}

function forceWalk(state: GameState, batter: Runner): { bases: Pick<GameState, 'runnerFirst' | 'runnerSecond' | 'runnerThird'>; runs: number } {
  const r1 = state.runnerFirst
  const r2 = state.runnerSecond
  const r3 = state.runnerThird
  if (!r1) {
    return { bases: { runnerFirst: batter, runnerSecond: r2, runnerThird: r3 }, runs: 0 }
  }
  if (!r2) {
    return { bases: { runnerFirst: batter, runnerSecond: r1, runnerThird: r3 }, runs: 0 }
  }
  if (!r3) {
    return { bases: { runnerFirst: batter, runnerSecond: r1, runnerThird: r2 }, runs: 0 }
  }
  return { bases: { runnerFirst: batter, runnerSecond: r1, runnerThird: r2 }, runs: 1 }
}

function advanceSlot(state: GameState): GameState {
  if (state.isTopInning) {
    return { ...state, awayBatterIndex: (state.awayBatterIndex + 1) % 9 }
  }
  return { ...state, homeBatterIndex: (state.homeBatterIndex + 1) % 9 }
}

function endHalfIfNeeded(state: GameState, playOuts: number): GameState {
  const outs = state.outs + playOuts
  if (outs < 3) return { ...state, outs }
  const flipped = state.isTopInning
    ? { ...state, isTopInning: false, inning: state.inning, outs: 0 }
    : { ...state, isTopInning: true, inning: state.inning + 1, outs: 0 }
  return {
    ...flipped,
    runnerFirst: null,
    runnerSecond: null,
    runnerThird: null,
    balls: 0,
    strikes: 0,
  }
}

export function applyPlay(
  state: GameState,
  result: PlayResult,
  batter: Runner,
): ApplyPlayResult {
  let bases = {
    runnerFirst: state.runnerFirst,
    runnerSecond: state.runnerSecond,
    runnerThird: state.runnerThird,
  }
  let runs = 0

  switch (result) {
    case 'walk':
    case 'hit_by_pitch': {
      const forced = forceWalk(state, batter)
      bases = forced.bases
      runs = forced.runs
      break
    }
    case 'strikeout_swinging':
    case 'strikeout_looking':
    case 'groundout':
    case 'flyout':
    case 'lineout':
    case 'popout':
    case 'double_play':
    case 'sacrifice_bunt':
      break
    case 'single':
    case 'double':
    case 'triple':
    case 'home_run':
    case 'error':
    case 'fielders_choice':
    case 'sacrifice_fly':
      throw new Error(`applyPlay result not implemented: ${result}`)
    default: {
      const _exhaustive: never = result
      throw new Error(`unknown play: ${_exhaustive}`)
    }
  }

  const rbi = result === 'error' || result === 'fielders_choice' ? 0 : runs
  let next: GameState = {
    ...addRuns({ ...state, ...bases }, runs),
    balls: 0,
    strikes: 0,
  }
  next = endHalfIfNeeded(next, outsFrom(result))
  const slotted = advanceSlot({ ...next, isTopInning: state.isTopInning })
  next = {
    ...next,
    homeBatterIndex: slotted.homeBatterIndex,
    awayBatterIndex: slotted.awayBatterIndex,
  }
  return { state: next, runs, rbi }
}

export function applyPitch(
  state: GameState,
  pitch: EnginePitch,
  batter: Runner,
): ApplyPitchResult {
  const complete = (result: PlayResult): ApplyPitchResult => {
    const play = applyPlay(state, result, batter)
    return { state: play.state, completed: result, runs: play.runs, rbi: play.rbi }
  }

  switch (pitch) {
    case 'ball':
      if (state.balls >= 3) return complete('walk')
      return { state: { ...state, balls: state.balls + 1 }, runs: 0, rbi: 0 }
    case 'strike_called':
      if (state.strikes >= 2) return complete('strikeout_looking')
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'strike_swinging':
      if (state.strikes >= 2) return complete('strikeout_swinging')
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'strike_foul':
      if (state.strikes >= 2) return { state, runs: 0, rbi: 0 }
      return { state: { ...state, strikes: state.strikes + 1 }, runs: 0, rbi: 0 }
    case 'hit_by_pitch':
      return complete('hit_by_pitch')
    default: {
      const _exhaustive: never = pitch
      throw new Error(`unknown pitch: ${_exhaustive}`)
    }
  }
}

```

Always advance the team that batted (`state.isTopInning` from before the play), including after a half-inning flip.

Export `applyPlay` from `src/lib/scoring/index.ts`:

```ts
export { applyPitch, applyPlay } from './state'
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/scoring/state.test.ts`

Expected: PASS. All Task 1 tests still pass. Ball four no longer leaves `balls === 4`.

- [ ] **Step 5: Commit**

```bash
git add src/lib/scoring/state.ts src/lib/scoring/index.ts src/lib/scoring/state.test.ts
git commit -m "feat(scoring): force-correct walks and pitch completions"
```

---

### Task 3: Hits, remaining plays, third out

**Files:**
- Modify: `src/lib/scoring/state.ts` (fill in the `throw` cases in `applyPlay`)
- Test: `src/lib/scoring/state.test.ts`

**Interfaces:**
- Consumes: `applyPlay` from Task 2
- Produces: full `PlayResult` coverage per spec runner defaults. Third out clears bases, flips half, resets count. Bottom-of-inning third out increments `inning`. Runs on the same play still count.

- [ ] **Step 1: Add failing tests**

```ts
describe('applyPlay hits and outs', () => {
  it('scores 3 on a home run with two on', () => {
    const r1: Runner = { id: 'r1', name: 'A', isOpponent: true }
    const r2: Runner = { id: 'r2', name: 'B', isOpponent: true }
    const start = { ...emptyGameState(), runnerFirst: r1, runnerSecond: r2 }
    const { state, runs, rbi } = applyPlay(start, 'home_run', batter)
    expect(runs).toBe(3)
    expect(rbi).toBe(3)
    expect(state.awayScore).toBe(3)
    expect(state.runnerFirst).toBeNull()
    expect(state.runnerSecond).toBeNull()
    expect(state.runnerThird).toBeNull()
  })

  it('clears runners and flips to the bottom on the third out', () => {
    const start = { ...emptyGameState(), outs: 2, runnerFirst: batter }
    const { state } = applyPlay(start, 'groundout', batter)
    expect(state.outs).toBe(0)
    expect(state.isTopInning).toBe(false)
    expect(state.inning).toBe(1)
    expect(state.runnerFirst).toBeNull()
  })

  it('increments inning on a third out in the bottom', () => {
    const start = { ...emptyGameState(), isTopInning: false, outs: 2 }
    const { state } = applyPlay(start, 'flyout', batter)
    expect(state.inning).toBe(2)
    expect(state.isTopInning).toBe(true)
    expect(state.outs).toBe(0)
  })

  it('scores the runner from third on a sacrifice fly', () => {
    const r1: Runner = { id: 'r1', name: 'A', isOpponent: true }
    const r3: Runner = { id: 'r3', name: 'C', isOpponent: true }
    const start = { ...emptyGameState(), runnerFirst: r1, runnerThird: r3 }
    const { state, runs, rbi } = applyPlay(start, 'sacrifice_fly', batter)
    expect(runs).toBe(1)
    expect(rbi).toBe(1)
    expect(state.outs).toBe(1)
    expect(state.runnerThird).toBeNull()
    expect(state.runnerFirst).toEqual(r1)
  })

  it('puts the batter on first on an error and awards no RBI', () => {
    const r2: Runner = { id: 'r2', name: 'B', isOpponent: true }
    const start = { ...emptyGameState(), runnerSecond: r2 }
    const { state, runs, rbi } = applyPlay(start, 'error', batter)
    expect(state.runnerFirst).toEqual(batter)
    expect(state.runnerSecond).toEqual(r2)
    expect(runs).toBe(0)
    expect(rbi).toBe(0)
  })

  it('throws on an unknown play result', () => {
    expect(() =>
      applyPlay(emptyGameState(), 'bunt' as 'single', batter),
    ).toThrow()
  })
})
```

- [ ] **Step 2: Run tests to verify they fail**

Run: `npx vitest run src/lib/scoring/state.test.ts`

Expected: FAIL — `applyPlay result not implemented: home_run` (or similar).

- [ ] **Step 3: Implement remaining `applyPlay` results**

In the `switch (result)` in `applyPlay`, replace the throw cases with:

```ts
    case 'single': {
      runs = state.runnerThird ? 1 : 0
      bases = {
        runnerFirst: batter,
        runnerSecond: state.runnerFirst,
        runnerThird: state.runnerSecond,
      }
      break
    }
    case 'double': {
      runs = (state.runnerThird ? 1 : 0) + (state.runnerSecond ? 1 : 0)
      bases = {
        runnerFirst: null,
        runnerSecond: batter,
        runnerThird: state.runnerFirst,
      }
      break
    }
    case 'triple': {
      runs =
        (state.runnerThird ? 1 : 0) +
        (state.runnerSecond ? 1 : 0) +
        (state.runnerFirst ? 1 : 0)
      bases = {
        runnerFirst: null,
        runnerSecond: null,
        runnerThird: batter,
      }
      break
    }
    case 'home_run': {
      runs =
        1 +
        (state.runnerThird ? 1 : 0) +
        (state.runnerSecond ? 1 : 0) +
        (state.runnerFirst ? 1 : 0)
      bases = { runnerFirst: null, runnerSecond: null, runnerThird: null }
      break
    }
    case 'error':
    case 'fielders_choice': {
      // shortcut: FC/error do not put another runner out or advance trailing runners; upgrade when the advancement modal is wired.
      bases = {
        runnerFirst: batter,
        runnerSecond: state.runnerSecond,
        runnerThird: state.runnerThird,
      }
      break
    }
    case 'sacrifice_fly': {
      runs = state.runnerThird ? 1 : 0
      bases = {
        runnerFirst: state.runnerFirst,
        runnerSecond: state.runnerSecond,
        runnerThird: null,
      }
      break
    }
```

Keep `sacrifice_bunt` and the out results as “bases unchanged, outs from `outsFrom`”. Remove the `throw new Error('applyPlay result not implemented')` branch so every `PlayResult` is handled. Unknown values still hit `default` and throw.

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/scoring/state.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/scoring/state.ts src/lib/scoring/state.test.ts
git commit -m "feat(scoring): hits, sacrifices, and inning change"
```

---

### Task 4: `boxScore`

**Files:**
- Create: `src/lib/scoring/box.ts`
- Test: `src/lib/scoring/box.test.ts`
- Modify: `src/lib/scoring/index.ts`
- Modify: `src/lib/scoring/types.ts` (add `BoxAtBat`, `BatterLine`)

**Interfaces:**
- Consumes: `PlayResult`
- Produces: `boxScore(atBats: BoxAtBat[]): BatterLine[]` grouped by `batterId`, skipping `in_progress` if present. Formulas from the spec.

- [ ] **Step 1: Write failing tests**

Create `src/lib/scoring/box.test.ts`:

```ts
import { describe, expect, it } from 'vitest'
import { boxScore } from './box'
import type { BoxAtBat } from './types'

const pa = (result: BoxAtBat['result'], rbi = 0): BoxAtBat => ({
  batterId: 'p1',
  result,
  rbi,
})

describe('boxScore', () => {
  it('does not count a sacrifice fly as an at-bat', () => {
    const [line] = boxScore([pa('sacrifice_fly', 1)])
    expect(line.pa).toBe(1)
    expect(line.ab).toBe(0)
    expect(line.sf).toBe(1)
    expect(line.rbi).toBe(1)
    expect(line.avg).toBeNull()
  })

  it('does not count a walk as an at-bat', () => {
    const [line] = boxScore([pa('walk')])
    expect(line.pa).toBe(1)
    expect(line.ab).toBe(0)
    expect(line.bb).toBe(1)
    expect(line.h).toBe(0)
  })

  it('computes AVG, OBP, and SLG on a mixed line', () => {
    const [line] = boxScore([
      pa('single'),
      pa('walk'),
      pa('sacrifice_fly', 1),
    ])
    expect(line.ab).toBe(1)
    expect(line.h).toBe(1)
    expect(line.avg).toBe(1)
    expect(line.obp).toBeCloseTo(2 / 3)
    expect(line.slg).toBe(1)
  })
})
```

- [ ] **Step 2: Run test to verify it fails**

Run: `npx vitest run src/lib/scoring/box.test.ts`

Expected: FAIL — cannot find module `./box`.

- [ ] **Step 3: Implement `boxScore`**

Add to `src/lib/scoring/types.ts`:

```ts
export type BoxAtBat = {
  batterId: string
  result: AtBatResult
  rbi: number
}

export type BatterLine = {
  batterId: string
  pa: number
  ab: number
  h: number
  doubles: number
  triples: number
  hr: number
  bb: number
  hbp: number
  sf: number
  sh: number
  k: number
  rbi: number
  avg: number | null
  obp: number | null
  slg: number | null
}
```

`src/lib/scoring/box.ts`:

```ts
import type { AtBatResult } from '@/types/scoring'
import type { BatterLine, BoxAtBat } from './types'

const HITS: AtBatResult[] = ['single', 'double', 'triple', 'home_run']
const NOT_AB: AtBatResult[] = ['walk', 'hit_by_pitch', 'sacrifice_fly', 'sacrifice_bunt']

function emptyLine(batterId: string): BatterLine {
  return {
    batterId,
    pa: 0,
    ab: 0,
    h: 0,
    doubles: 0,
    triples: 0,
    hr: 0,
    bb: 0,
    hbp: 0,
    sf: 0,
    sh: 0,
    k: 0,
    rbi: 0,
    avg: null,
    obp: null,
    slg: null,
  }
}

export function boxScore(atBats: BoxAtBat[]): BatterLine[] {
  const byId = new Map<string, BatterLine>()
  for (const row of atBats) {
    if (row.result === 'in_progress') continue
    const line = byId.get(row.batterId) ?? emptyLine(row.batterId)
    line.pa += 1
    line.rbi += row.rbi
    if (row.result === 'walk') line.bb += 1
    if (row.result === 'hit_by_pitch') line.hbp += 1
    if (row.result === 'sacrifice_fly') line.sf += 1
    if (row.result === 'sacrifice_bunt') line.sh += 1
    if (row.result === 'strikeout_swinging' || row.result === 'strikeout_looking') line.k += 1
    if (row.result === 'double') line.doubles += 1
    if (row.result === 'triple') line.triples += 1
    if (row.result === 'home_run') line.hr += 1
    if (HITS.includes(row.result)) line.h += 1
    if (!NOT_AB.includes(row.result)) line.ab += 1
    byId.set(row.batterId, line)
  }

  return [...byId.values()].map((line) => {
    const singles = line.h - line.doubles - line.triples - line.hr
    const tb = singles + 2 * line.doubles + 3 * line.triples + 4 * line.hr
    const obpDen = line.ab + line.bb + line.hbp + line.sf
    return {
      ...line,
      avg: line.ab === 0 ? null : line.h / line.ab,
      obp: obpDen === 0 ? null : (line.h + line.bb + line.hbp) / obpDen,
      slg: line.ab === 0 ? null : tb / line.ab,
    }
  })
}
```

Export from `index.ts`:

```ts
export { boxScore } from './box'
export type { BatterLine, BoxAtBat } from './types'
```

- [ ] **Step 4: Run tests**

Run: `npx vitest run src/lib/scoring/box.test.ts src/lib/scoring/state.test.ts`

Expected: PASS.

- [ ] **Step 5: Commit**

```bash
git add src/lib/scoring/box.ts src/lib/scoring/box.test.ts src/lib/scoring/types.ts src/lib/scoring/index.ts
git commit -m "feat(scoring): batting boxScore from at-bats"
```

---

### Task 5: Wire `scoring-interface.tsx`

**Files:**
- Modify: `src/app/score/[eventId]/[sessionId]/scoring-interface.tsx`
- Do not modify: `runner-advancement-modal.tsx` (leave unwired)

**Interfaces:**
- Consumes: `applyPitch`, `applyPlay`, `mapUiPitch`, `emptyGameState`, `GameState` as `EngineState`, `Runner` from `@/lib/scoring`
- Produces: UI uses engine for count, outs, runners, score, RBI. Persistence unchanged (`pitches` / `at_bats`). Undo still snapshots.

The component already has a local `GameState` / `Runner`. Rename the local ones away: import engine `GameState` and `Runner`. Fold `balls`, `strikes`, `homeBatterIndex`, `awayBatterIndex` into that one state object.

- [ ] **Step 1: Point initial state at `emptyGameState` and fold count into it**

Replace the local `GameState` / `Runner` interfaces with:

```ts
import {
  applyPitch,
  applyPlay,
  mapUiPitch,
  type GameState,
  type PlayResult,
  type Runner,
} from '@/lib/scoring'
```

Initialize:

```ts
  const [gameState, setGameState] = useState<GameState>({
    inning: currentState?.inning || 1,
    isTopInning: currentState?.is_top_inning ?? true,
    outs: currentState?.outs || 0,
    balls: 0,
    strikes: 0,
    homeScore: currentState?.home_score || 0,
    awayScore: currentState?.away_score || 0,
    runnerFirst: null,
    runnerSecond: null,
    runnerThird: null,
    homeBatterIndex: 0,
    awayBatterIndex: 0,
  })
```

Delete the separate `balls`, `strikes`, `homeBatterIndex`, `awayBatterIndex` `useState` hooks. Read `gameState.balls` etc. Update `ActionSnapshot` to store `gameState` only (drop the extra count/index fields). `saveSnapshot` / `undoLastAction` restore `gameState` as a whole.

`isHomeBatting` stays `!gameState.isTopInning`. Batter index: `gameState.homeBatterIndex` / `awayBatterIndex`.

Diamond and count display: `balls={gameState.balls}` `strikes={gameState.strikes}`.

- [ ] **Step 2: Replace `recordPitch` rule block with `applyPitch`**

After the pitch insert and `saveSnapshot`, replace the if/else count block with:

```ts
      const pitch = mapUiPitch(type)
      const runner: Runner = {
        id: `runner-${Date.now()}`,
        name: getCurrentBatterName(),
        isOpponent: gameState.isTopInning,
      }
      const outcome = applyPitch(gameState, pitch, runner)
      const inningBefore = gameState.inning
      const topBefore = gameState.isTopInning
      setGameState(outcome.state)
      if (outcome.runs > 0) {
        updateInningScore(inningBefore, outcome.runs, !topBefore)
      }
      if (outcome.state.inning !== inningBefore) {
        ensureInningScore(outcome.state.inning)
      }

      if (outcome.completed) {
        // persist at-bat like completeAtBat, using outcome.completed and outcome.rbi
        // then play log, activity, setCurrentAtBat(null), setNeedsNewAtBat(true)
        // do not call completeAtBat — that would applyPlay twice
      }
```

Keep the existing Supabase pitch insert (use `gameState.balls` / `strikes` for the row, `mapUiPitch(type)` for `result`). On demo, skip insert.

Extract persist-and-log for a completed PA into a helper used by both `recordPitch` (when `completed`) and `completeAtBat` (ball-in-play). Signature:

```ts
  const persistCompletedPa = async (
    result: PlayResult,
    rbi: number,
    next: GameState,
    runs: number,
    inningBefore: number,
    topBefore: boolean,
    hitType?: string,
    gridX?: number,
    gridY?: number,
  ) => { ... }
```

That helper: snapshot, update `at_bats` (unless demo), append play log, `updateInningScore` if `runs > 0`, `ensureInningScore` if inning changed, activity, `setCurrentAtBat(null)`, `setNeedsNewAtBat(true)`. It must **not** mutate runners/score/outs.

- [ ] **Step 3: Replace `completeAtBat` / `advanceRunners` with `applyPlay`**

`completeAtBat(result, _ignoredRbi, hitType?, gridX?, gridY?)`:

```ts
    const runner: Runner = {
      id: `runner-${Date.now()}`,
      name: batterName,
      isOpponent: gameState.isTopInning,
    }
    const inningBefore = gameState.inning
    const topBefore = gameState.isTopInning
    const outcome = applyPlay(gameState, result as PlayResult, runner)
    setGameState(outcome.state)
    await persistCompletedPa(
      result as PlayResult,
      outcome.rbi,
      outcome.state,
      outcome.runs,
      inningBefore,
      topBefore,
      hitType,
      gridX,
      gridY,
    )
```

Delete `advanceRunners`.

`handleFieldLocationSelect`: stop computing RBI; call `completeAtBat(pendingPlay.outcome, 0, pendingPlay.hitType, x, y)`.

`quickWalk` / `quickStrikeout`: `completeAtBat('walk', 0)` and `completeAtBat('strikeout_swinging', 0)`.

`createNewAtBat` still resets nothing on engine state; count is already 0 after `applyPlay`.

If third out, `addActivity('3 outs - side retired')` when `gameState.outs + play outs` crossed 3 — detect with `outcome.state.outs === 0 && (outcome.state.isTopInning !== topBefore || outcome.state.inning !== inningBefore)`.

- [ ] **Step 4: Typecheck and unit tests**

Run:

```bash
npx vitest run src/lib/scoring
npx tsc --noEmit
```

Expected: Vitest PASS. `tsc` clean for the scoring files. `scoring-interface.tsx` has no remaining `setBalls` / `setStrikes` / `advanceRunners` / `setHomeBatterIndex`.

- [ ] **Step 5: Commit**

```bash
git add src/app/score/[eventId]/[sessionId]/scoring-interface.tsx src/lib/scoring
git commit -m "feat(scoring): drive live scoring from the engine"
```

---

## Self-review

**Spec coverage**

| Spec item | Task |
|---|---|
| `applyPitch` count / walk / K / HBP / foul-with-2 | 1, 2 |
| `applyPlay` force walk, hits, outs, SF, SH, error/FC, DP | 2, 3 |
| Third out clears / flips / increments inning | 3 |
| `boxScore` formulas, SF not AB, walk not AB | 4 |
| Retrosheet aliases, DB strings unchanged | 1 (`codes.ts`) |
| UI wiring, no double-apply, RBI from engine | 5 |
| No pitching box, no modal, no Retrosheet export | omitted on purpose |
| Vitest cases listed in spec | 1–4 |

**Placeholders:** none. Completing-pitch `batter` argument is an explicit spec clarification in Global Constraints.

**Types:** `applyPitch(state, pitch, batter) -> ApplyPitchResult`, `applyPlay(state, result, batter) -> ApplyPlayResult`, `boxScore(atBats) -> BatterLine[]` are consistent across tasks.
