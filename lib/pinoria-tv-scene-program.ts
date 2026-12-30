/** PAP-3170 · Epic PAP-650 (Pinoria TV).
 * Pure Scene Program & unified FIFO queue state machine (Step 1).
 *
 * Founder rules (2026-12-29):
 * - WC: Welcome -> Gift (15s fixed, async on Station) -> [Garden Harvest ~10s] -> House
 * - FW: Departure Transition -> Farewell -> [Garden ~10s]
 * - Evolve & Wish: independent triggers queued FIFO in the same unified queue
 * - Ads: lowest priority — only start when main queue is empty, never interrupt real
 *   programs, and are ALWAYS immediately preempted by any real trigger (WC/FW/Evolve/Wish).
 * - Frozen Gift payload stays bound to its WC program for its full fixed duration,
 *   immune to concurrent check-ins, cursor advances, or SSE reconnects.
 */

export const SCENE_STEP_DURATION_MS = {
  WELCOME: 5200,
  GIFT: 15000,
  GARDEN_HARVEST: 10000,
  HANDOFF: 1800,
  DEPARTURE_TRANSITION: 1200,
  FAREWELL: 5200,
  GARDEN_FAREWELL: 10000,
} as const;

export type TvProgramKind = "WC" | "FW" | "EVOLVE" | "WISH" | "AD";

export type TvProgramStepKind =
  | "WELCOME"
  | "GIFT"
  | "GARDEN_HARVEST"
  | "HANDOFF"
  | "DEPARTURE_TRANSITION"
  | "FAREWELL"
  | "GARDEN_FAREWELL"
  | "EVOLVE"
  | "WISH"
  | "AD";

export type TvProgramStep = Readonly<{
  kind: TvProgramStepKind;
  durationMs: number;
  optional?: boolean;
}>;

export type FrozenGiftPayload<TItem = unknown> = Readonly<{
  visitId: string;
  selfId: string;
  name: string;
  offers: readonly TItem[];
}>;

export type TvSceneProgram<TItem = unknown> = Readonly<{
  id: string;
  kind: TvProgramKind;
  selfId: string;
  sourceType: string;
  sourceId: string;
  steps: readonly TvProgramStep[];
  stepIndex: number;
  frozenGift?: FrozenGiftPayload<TItem>;
}>;

export type TvProgramQueueState<TItem = unknown> = Readonly<{
  active: TvSceneProgram<TItem> | null;
  queued: readonly TvSceneProgram<TItem>[];
  activeAd: TvSceneProgram<TItem> | null;
}>;

export function emptyProgramQueue<TItem = unknown>(): TvProgramQueueState<TItem> {
  return { active: null, queued: [], activeAd: null };
}

export function buildWcProgram<TItem = unknown>(input: {
  id: string;
  selfId: string;
  sourceType: string;
  sourceId: string;
  includeGift?: boolean;
  includeGardenHarvest?: boolean;
  frozenGift?: FrozenGiftPayload<TItem>;
}): TvSceneProgram<TItem> {
  const steps: TvProgramStep[] = [
    { kind: "WELCOME", durationMs: SCENE_STEP_DURATION_MS.WELCOME },
  ];
  if (input.includeGift !== false) {
    steps.push({ kind: "GIFT", durationMs: SCENE_STEP_DURATION_MS.GIFT, optional: true });
  }
  if (input.includeGardenHarvest) {
    steps.push({ kind: "GARDEN_HARVEST", durationMs: SCENE_STEP_DURATION_MS.GARDEN_HARVEST, optional: true });
  }
  steps.push({ kind: "HANDOFF", durationMs: SCENE_STEP_DURATION_MS.HANDOFF });
  return {
    id: input.id,
    kind: "WC",
    selfId: input.selfId,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    steps,
    stepIndex: 0,
    ...(input.frozenGift ? { frozenGift: input.frozenGift } : {}),
  };
}

export function buildFwProgram<TItem = unknown>(input: {
  id: string;
  selfId: string;
  sourceType: string;
  sourceId: string;
  includeGardenFarewell?: boolean;
}): TvSceneProgram<TItem> {
  const steps: TvProgramStep[] = [
    { kind: "DEPARTURE_TRANSITION", durationMs: SCENE_STEP_DURATION_MS.DEPARTURE_TRANSITION },
    { kind: "FAREWELL", durationMs: SCENE_STEP_DURATION_MS.FAREWELL },
  ];
  if (input.includeGardenFarewell) {
    steps.push({ kind: "GARDEN_FAREWELL", durationMs: SCENE_STEP_DURATION_MS.GARDEN_FAREWELL, optional: true });
  }
  return {
    id: input.id,
    kind: "FW",
    selfId: input.selfId,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    steps,
    stepIndex: 0,
  };
}

export function buildStandaloneProgram<TItem = unknown>(input: {
  id: string;
  kind: "EVOLVE" | "WISH" | "AD";
  selfId: string;
  sourceType: string;
  sourceId: string;
  durationMs: number;
}): TvSceneProgram<TItem> {
  return {
    id: input.id,
    kind: input.kind,
    selfId: input.selfId,
    sourceType: input.sourceType,
    sourceId: input.sourceId,
    steps: [{ kind: input.kind, durationMs: input.durationMs }],
    stepIndex: 0,
  };
}

function sameProgramKey<TItem>(a: TvSceneProgram<TItem>, b: TvSceneProgram<TItem>): boolean {
  return a.id === b.id && a.selfId === b.selfId && a.sourceType === b.sourceType && a.sourceId === b.sourceId;
}

/** Enqueue a program into the unified FIFO queue.
 * - AD has lowest priority: only activates when main queue is empty and no AD is running.
 * - Any non-AD trigger (WC/FW/EVOLVE/WISH) immediately preempts any running AD.
 * - FW cancels queued (not-yet-started) WC programs for the same actor/visit.
 */
export function enqueueProgram<TItem>(
  state: TvProgramQueueState<TItem>,
  program: TvSceneProgram<TItem>,
): TvProgramQueueState<TItem> {
  if (program.kind === "AD") {
    if (state.active || state.queued.length > 0 || state.activeAd) return state;
    return { active: null, queued: [], activeAd: program };
  }

  // Deduplicate against currently active or queued real programs.
  if (
    (state.active && sameProgramKey(state.active, program)) ||
    state.queued.some((item) => sameProgramKey(item, program))
  ) {
    return state;
  }

  // Cancel queued (unstarted) WC programs for the same visit when FW arrives.
  const filteredQueued = program.kind === "FW"
    ? state.queued.filter(
        (item) => !(item.kind === "WC" && item.selfId === program.selfId && item.sourceId === program.sourceId),
      )
    : state.queued;

  // Real triggers ALWAYS immediately preempt any running AD.
  if (!state.active) {
    return { active: program, queued: filteredQueued, activeAd: null };
  }
  return { active: state.active, queued: [...filteredQueued, program], activeAd: null };
}

/** Attach a validated, predecoded Gift snapshot onto a matching WC program
 * (active or queued). Once frozen, Gift display runs its full fixed 15s
 * regardless of concurrent check-ins, cursor bumps, or SSE reconnects.
 */
export function attachFrozenGift<TItem>(
  state: TvProgramQueueState<TItem>,
  gift: FrozenGiftPayload<TItem>,
): TvProgramQueueState<TItem> {
  if (!gift.offers.length) return state;
  const attach = (program: TvSceneProgram<TItem>): TvSceneProgram<TItem> => {
    if (program.kind !== "WC" || program.selfId !== gift.selfId || program.sourceId !== gift.visitId) {
      return program;
    }
    // Never overwrite an already-frozen Gift snapshot mid-program.
    if (program.frozenGift) return program;
    return { ...program, frozenGift: gift };
  };
  return {
    active: state.active ? attach(state.active) : null,
    queued: state.queued.map(attach),
    activeAd: state.activeAd,
  };
}

function isStepPlayable<TItem>(program: TvSceneProgram<TItem>, step: TvProgramStep): boolean {
  if (step.kind === "GIFT") {
    return Boolean(program.frozenGift && program.frozenGift.offers.length > 0);
  }
  return true;
}

/** Advance the currently playing program to its next playable step, or pop the
 * next queued FIFO program when finished. Optional unready steps (e.g. GIFT
 * without frozen offers) are skipped cleanly without stalling the queue.
 */
export function advanceProgramStep<TItem>(
  state: TvProgramQueueState<TItem>,
): TvProgramQueueState<TItem> {
  if (state.active) {
    let nextIndex = state.active.stepIndex + 1;
    while (nextIndex < state.active.steps.length) {
      const candidate = state.active.steps[nextIndex];
      if (!candidate.optional || isStepPlayable(state.active, candidate)) {
        return {
          active: { ...state.active, stepIndex: nextIndex },
          queued: state.queued,
          activeAd: null,
        };
      }
      nextIndex += 1;
    }
    const [nextActive, ...rest] = state.queued;
    return {
      active: nextActive ?? null,
      queued: rest,
      activeAd: null,
    };
  }
  if (state.activeAd) {
    return { active: null, queued: state.queued, activeAd: null };
  }
  return state;
}

export function currentProgramStep<TItem>(
  state: TvProgramQueueState<TItem>,
): { program: TvSceneProgram<TItem>; step: TvProgramStep } | null {
  const program = state.active ?? state.activeAd;
  if (!program) return null;
  const step = program.steps[program.stepIndex];
  return step ? { program, step } : null;
}

/** Helper for ReceptionTv: freeze a validated Gift snapshot onto the head
 * arrival scene once media is ready so the 15s Gift screen cannot be dropped
 * by subsequent cursor bumps, concurrent check-ins, or SSE reconnects.
 */
export function freezeGiftOnArrivalScene<
  TItem,
  TScene extends {
    id: string;
    kind: "arrival" | "departure";
    pinoriaSelfId: string;
    sourceId: string;
    frozenGift?: FrozenGiftPayload<TItem>;
  },
>(queue: readonly TScene[], gift: FrozenGiftPayload<TItem>): TScene[] {
  const head = queue[0];
  if (
    !head ||
    head.kind !== "arrival" ||
    head.pinoriaSelfId !== gift.selfId ||
    head.sourceId !== gift.visitId ||
    !gift.offers.length ||
    head.frozenGift
  ) {
    return queue as TScene[];
  }
  return [{ ...head, frozenGift: gift }, ...queue.slice(1)];
}

/** On snapshot reconnect (e.g. after routine SSE stream rotation), keep any
 * arrival scene whose actor is still present with the exact same source so an
 * active Welcome or 15s frozen Gift is never wiped mid-display. Departures and
 * stale/absent arrivals are dropped cleanly. */
export function retainCurrentScenesOnReconnect<
  TScene extends {
    kind: "arrival" | "departure";
  },
>(queue: readonly TScene[], isArrivalStillPresent: (scene: TScene) => boolean): TScene[] {
  return queue.filter((queued) => queued.kind === "arrival" && isArrivalStillPresent(queued));
}
