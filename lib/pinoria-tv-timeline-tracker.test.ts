import assert from "node:assert/strict";
import test from "node:test";
import {
  clearTvTimeline,
  formatTimelineRow,
  getTvTimeline,
  MAX_TIMELINE_ENTRIES,
  recordTvTimeline,
  shortRef,
  subscribeTvTimeline,
} from "./pinoria-tv-timeline-tracker";

test("PAP-3170: timeline tracker caps buffer at MAX_TIMELINE_ENTRIES and notifies subscribers", () => {
  clearTvTimeline();
  let notifications = 0;
  const unsub = subscribeTvTimeline(() => { notifications += 1; });

  for (let i = 0; i < MAX_TIMELINE_ENTRIES + 15; i += 1) {
    recordTvTimeline({ type: "SCENE_START", seq: String(i), kind: "arrival", phase: "performance" }, 1_000 + i);
  }
  unsub();

  const entries = getTvTimeline();
  assert.equal(entries.length, MAX_TIMELINE_ENTRIES);
  assert.equal(entries[0].seq, "15");
  assert.equal(entries.at(-1)?.seq, String(MAX_TIMELINE_ENTRIES + 14));
  assert.equal(notifications, MAX_TIMELINE_ENTRIES + 15);
  clearTvTimeline();
});

test("PAP-3170: shortRef trims UUIDs to non-PII 8-char suffix", () => {
  assert.equal(shortRef("01a2c5d2-247b-7fba-831d-abdeae9dc85b"), "ae9dc85b");
  assert.equal(shortRef("abc"), "abc");
  assert.equal(shortRef(""), undefined);
  assert.equal(shortRef(null), undefined);
});

test("PAP-3170: formatTimelineRow renders readable diagnostics for Welcome/Gift/Gap events", () => {
  const entry = recordTvTimeline({
    type: "SCENE_END",
    seq: "296",
    kind: "arrival",
    phase: "dressing",
    visitRef: "ae9dc85b",
    durationMs: 15012,
    reason: "phase_change",
  }, Date.UTC(2026, 11, 30, 11, 30, 45, 123));
  const row = formatTimelineRow(entry);
  assert.match(row, /11:30:45\.123 SCENE_END arrival dressing #296 v:ae9dc85b 15012ms \(phase_change\)/);
  clearTvTimeline();
});
