import assert from "node:assert/strict";
import test from "node:test";
import { buildPrevAgentMap, houseTileCount, MAX_HOUSE_TILES, type HouseLook } from "./house-gpu";
import type { AmbientAgent } from "./ambient-house-motion";
import { welcomeExit } from "../../lib/pap2973-welcome";

function makeLook(id: string, fingerprint: string, hasBlink: boolean): HouseLook {
  return {
    id,
    frame: {
      fingerprint,
      layers: [
        {
          slot: "FACE",
          src: "data:image/png;base64,AA==",
          closeEyeSrc: hasBlink ? "data:image/png;base64,BB==" : undefined,
          x: 0,
          y: 0,
          width: 100,
          height: 100,
          imageX: 0,
          imageY: 0,
          rotation: 0,
          scale: 1,
          opacity: 1,
        },
      ],
    } as HouseLook["frame"],
  };
}

function makeAgent(id: string, x: number, y: number): AmbientAgent {
  return {
    id,
    laneId: "lane-1",
    x,
    y,
    depth: "front",
    motionState: "walk",
    direction: 1,
    speed: 40,
    activityEpoch: 0,
    activityRemainingMs: 1000,
  };
}

test("PAP-3160: houseTileCount accurately accounts for blinking pairs against MAX_HOUSE_TILES", () => {
  const exactly64Blinking = Array.from({ length: 64 }, (_, i) => makeLook(`a-${i}`, `fp-${i}`, true));
  assert.equal(houseTileCount(exactly64Blinking), MAX_HOUSE_TILES);

  const sixtyFiveBlinking = Array.from({ length: 65 }, (_, i) => makeLook(`a-${i}`, `fp-${i}`, true));
  assert.equal(houseTileCount(sixtyFiveBlinking), 130);
  assert.ok(houseTileCount(sixtyFiveBlinking) > MAX_HOUSE_TILES);
});

test("PAP-3160: houseTileCount deduplicates actors sharing the same outfit fingerprint", () => {
  const looks = [
    makeLook("a-1", "shared-fp", true),
    makeLook("a-2", "shared-fp", true),
    makeLook("a-3", "unique-fp", false),
  ];
  assert.equal(houseTileCount(looks), 3);
});

test("PAP-3160: buildPrevAgentMap matches reordered actors by id instead of array index", () => {
  const prev = [makeAgent("alice", 100, 200), makeAgent("bob", 300, 400)];
  const map = buildPrevAgentMap(prev);
  assert.equal(map.get("bob")?.x, 300);
  assert.equal(map.get("alice")?.y, 200);
  assert.equal(map.get("charlie"), undefined);
});

test("PAP-3160: failed gift media marks empty and exits Welcome immediately instead of waiting 10s", () => {
  assert.equal(welcomeExit("empty", 0, true), "handoff");
  assert.equal(welcomeExit("pending", 0, true), "wait");
  assert.equal(welcomeExit("ready", 0, true), "dressing");
});
