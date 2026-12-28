import test from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import {
  BO_CALENDAR_RO_ORIGIN,
  boCalendarReadonlyUrl,
  isBoCalendarMutationRequest,
  validateBoCalendarReadonlyEnv,
  type BoCalendarReadonlyEnv,
} from "./bo-calendar-readonly-regression";

const validEnv: BoCalendarReadonlyEnv = {
  BO_CALENDAR_RO_RUN: "1",
  BO_CALENDAR_RO_EXPECTED_SHA: "a".repeat(40),
  BO_CALENDAR_RO_SERVING_SHA: "a".repeat(40),
  BO_CALENDAR_RO_STORAGE_STATE: "private/manager-qa.json",
  BO_CALENDAR_RO_EXPECTED_CENTER: "QA",
};

test("BO /bo/calendar read-only Staging preflight passes with complete valid env", () => {
  assert.deepEqual(validateBoCalendarReadonlyEnv(validEnv), []);
});

for (const [label, override] of [
  ["missing explicit opt-in", { BO_CALENDAR_RO_RUN: undefined }],
  ["short expected SHA", { BO_CALENDAR_RO_EXPECTED_SHA: "abc123" }],
  ["missing serving SHA", { BO_CALENDAR_RO_SERVING_SHA: undefined }],
  ["mismatched serving SHA", { BO_CALENDAR_RO_SERVING_SHA: "b".repeat(40) }],
  ["missing storageState", { BO_CALENDAR_RO_STORAGE_STATE: undefined }],
  ["remote storageState URL", { BO_CALENDAR_RO_STORAGE_STATE: "https://example.org/state.json" }],
  ["non-json storageState", { BO_CALENDAR_RO_STORAGE_STATE: "private/state.txt" }],
  ["blank expected Center", { BO_CALENDAR_RO_EXPECTED_CENTER: "   " }],
] as const) {
  test(`BO /bo/calendar FAIL CLOSED: ${label}`, () => {
    assert.ok(validateBoCalendarReadonlyEnv({ ...validEnv, ...override }).length > 0);
  });
}

test("BO /bo/calendar URL is immutable and Staging-only", () => {
  assert.equal(BO_CALENDAR_RO_ORIGIN, "https://bo.staging.pinohouse.art");
  assert.equal(boCalendarReadonlyUrl(), "https://bo.staging.pinohouse.art/bo/calendar");
});

test("BO /bo/calendar mutation guard flags write methods only on calendar exclusions API", () => {
  const base = "https://bo.staging.pinohouse.art/api/bo/delivery/calendar-exclusions";
  assert.equal(isBoCalendarMutationRequest("GET", base), false);
  assert.equal(isBoCalendarMutationRequest("HEAD", base), false);
  assert.equal(isBoCalendarMutationRequest("POST", base), true);
  assert.equal(isBoCalendarMutationRequest("POST", `${base}/preview`), true);
  assert.equal(isBoCalendarMutationRequest("DELETE", `${base}/0198d050-56c1-7ac5-b9ab-b0e45d912345`), true);
  assert.equal(isBoCalendarMutationRequest("POST", "https://example.org/api/bo/delivery/calendar-exclusions"), false);
  assert.equal(isBoCalendarMutationRequest("POST", "not-a-url"), false);
});

test("BO /bo/calendar view exposes expected read-only regression contract", async () => {
  const source = await readFile("app/bo/calendar/BoCalendarClosuresView.tsx", "utf8");
  assert.match(source, /label="Holidays & closures"/);
  assert.match(source, /<h2>Publish closure<\/h2>/);
  assert.match(source, /<h2>Calendar exclusions<\/h2>/);
  assert.match(source, /disabled=\{!command \|\| busy\}/);
  assert.match(source, /boApi\.calendarScope\(\)/);
  assert.match(source, /boApi\.calendarExclusions\(centerId\)/);
  assert.doesNotMatch(source, /\bfetch\(/);
});
