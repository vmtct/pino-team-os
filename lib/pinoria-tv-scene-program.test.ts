import assert from "node:assert/strict";
import test from "node:test";
import {
  advanceProgramStep,
  attachFrozenGift,
  buildFwProgram,
  buildStandaloneProgram,
  buildWcProgram,
  currentProgramStep,
  emptyProgramQueue,
  enqueueProgram,
  freezeGiftOnArrivalScene,
  retainCurrentScenesOnReconnect,
  SCENE_STEP_DURATION_MS,
  type FrozenGiftPayload,
} from "./pinoria-tv-scene-program";

test("PAP-3170: WC program plays Welcome (5.2s) -> frozen Gift (15s) -> Handoff (1.8s) and survives concurrent check-ins", () => {
  let q = emptyProgramQueue<{ itemId: string }>();
  const wc1 = buildWcProgram<{ itemId: string }>({
    id: "seq-1",
    selfId: "self-1",
    sourceType: "STUDENT_VISIT",
    sourceId: "visit-1",
  });
  const wc2 = buildWcProgram<{ itemId: string }>({
    id: "seq-2",
    selfId: "self-2",
    sourceType: "STAFF",
    sourceId: "shift-2",
  });

  q = enqueueProgram(q, wc1);
  assert.equal(currentProgramStep(q)?.step.kind, "WELCOME");
  assert.equal(currentProgramStep(q)?.step.durationMs, SCENE_STEP_DURATION_MS.WELCOME);

  // Freeze validated Gift onto active WC1, then enqueue a second check-in concurrently.
  q = attachFrozenGift(q, {
    visitId: "visit-1",
    selfId: "self-1",
    name: "Bé A",
    offers: [{ itemId: "hat-1" }],
  });
  q = enqueueProgram(q, wc2);
  assert.equal(q.queued.length, 1);

  // Advance Welcome -> Gift (15s fixed) with frozen offers intact despite WC2 queued.
  q = advanceProgramStep(q);
  const giftStep = currentProgramStep(q);
  assert.equal(giftStep?.step.kind, "GIFT");
  assert.equal(giftStep?.step.durationMs, 15000);
  assert.equal(giftStep?.program.frozenGift?.offers[0].itemId, "hat-1");

  // Advance Gift -> Handoff -> next queued FIFO program (WC2).
  q = advanceProgramStep(q);
  assert.equal(currentProgramStep(q)?.step.kind, "HANDOFF");
  q = advanceProgramStep(q);
  assert.equal(currentProgramStep(q)?.program.id, "seq-2");
  assert.equal(currentProgramStep(q)?.step.kind, "WELCOME");
});

test("PAP-3170: WC skips optional Gift step cleanly when offers are not ready, never stalling FIFO queue", () => {
  let q = emptyProgramQueue();
  q = enqueueProgram(q, buildWcProgram({ id: "seq-1", selfId: "s1", sourceType: "STUDENT_VISIT", sourceId: "v1" }));
  q = advanceProgramStep(q);
  assert.equal(currentProgramStep(q)?.step.kind, "HANDOFF");
  q = advanceProgramStep(q);
  assert.equal(currentProgramStep(q), null);
});

test("PAP-3170: Ads have lowest priority and are ALWAYS immediately preempted by WC, FW, EVOLVE, or WISH", () => {
  const ad = buildStandaloneProgram({ id: "ad-1", kind: "AD", selfId: "ad", sourceType: "AD", sourceId: "ad-1", durationMs: 15000 });
  const wc = buildWcProgram({ id: "wc-1", selfId: "s1", sourceType: "STUDENT_VISIT", sourceId: "v1" });
  const wish = buildStandaloneProgram({ id: "wish-1", kind: "WISH", selfId: "s2", sourceType: "WISH", sourceId: "w1", durationMs: 8000 });
  const evolve = buildStandaloneProgram({ id: "evo-1", kind: "EVOLVE", selfId: "s3", sourceType: "EVOLVE", sourceId: "e1", durationMs: 9000 });

  // Ad can start only when main queue is empty.
  let q = enqueueProgram(emptyProgramQueue(), ad);
  assert.equal(currentProgramStep(q)?.program.kind, "AD");

  // Real trigger (WC) immediately preempts running Ad.
  q = enqueueProgram(q, wc);
  assert.equal(q.activeAd, null);
  assert.equal(currentProgramStep(q)?.program.kind, "WC");

  // Ad cannot start while main queue is active.
  q = enqueueProgram(q, ad);
  assert.equal(q.activeAd, null);

  // Separate triggers (WISH, EVOLVE) queue FIFO behind WC and preempt Ad when idle.
  let q2 = enqueueProgram(emptyProgramQueue(), ad);
  q2 = enqueueProgram(q2, wish);
  assert.equal(q2.activeAd, null);
  assert.equal(currentProgramStep(q2)?.program.kind, "WISH");

  let q3 = enqueueProgram(emptyProgramQueue(), ad);
  q3 = enqueueProgram(q3, evolve);
  assert.equal(q3.activeAd, null);
  assert.equal(currentProgramStep(q3)?.program.kind, "EVOLVE");
});

test("PAP-3170: FW cancels queued (unstarted) WC for the same visit", () => {
  let q = emptyProgramQueue();
  q = enqueueProgram(q, buildWcProgram({ id: "wc-1", selfId: "s1", sourceType: "STUDENT_VISIT", sourceId: "v1" }));
  q = enqueueProgram(q, buildWcProgram({ id: "wc-2", selfId: "s2", sourceType: "STUDENT_VISIT", sourceId: "v2" }));
  q = enqueueProgram(q, buildFwProgram({ id: "fw-2", selfId: "s2", sourceType: "STUDENT_VISIT", sourceId: "v2" }));
  assert.deepEqual(q.queued.map((p) => p.id), ["fw-2"]);
});

test("PAP-3170: freezeGiftOnArrivalScene freezes once onto matching head arrival scene", () => {
  const queue: Array<{ id: string; kind: "arrival"; pinoriaSelfId: string; sourceId: string; frozenGift?: FrozenGiftPayload<string> }> = [
    { id: "1", kind: "arrival", pinoriaSelfId: "s1", sourceId: "v1" },
    { id: "2", kind: "arrival", pinoriaSelfId: "s2", sourceId: "v2" },
  ];
  const frozen = freezeGiftOnArrivalScene(queue, {
    visitId: "v1",
    selfId: "s1",
    name: "Bé A",
    offers: ["item-1"],
  });
  assert.equal(frozen[0].frozenGift?.visitId, "v1");
  assert.equal(frozen[1].frozenGift, undefined);

  // Calling again does not overwrite already-frozen gift.
  const second = freezeGiftOnArrivalScene(frozen, {
    visitId: "v1",
    selfId: "s1",
    name: "Bé A",
    offers: ["item-2"],
  });
  assert.equal(second[0].frozenGift?.offers[0], "item-1");
});

test("PAP-3170: retainCurrentScenesOnReconnect preserves active/frozen arrivals and drops absent or departure scenes", () => {
  const queue = [
    { id: "1", kind: "arrival" as const, pinoriaSelfId: "s1", sourceId: "v1", frozenGift: { visitId: "v1", selfId: "s1", name: "A", offers: ["hat-1"] } },
    { id: "2", kind: "arrival" as const, pinoriaSelfId: "s2", sourceId: "v2" },
    { id: "3", kind: "departure" as const, pinoriaSelfId: "s3", sourceId: "v3" },
  ];
  const kept = retainCurrentScenesOnReconnect(queue, (scene) => scene.sourceId === "v1");
  assert.deepEqual(kept.map((item) => item.id), ["1"]);
  assert.equal(kept[0].frozenGift?.offers[0], "hat-1");
});
