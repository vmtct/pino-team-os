import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";
const source = readFileSync(new URL("../app/bo/workforce/staffs/StaffCurrentProfileLiveRead.tsx", import.meta.url), "utf8");
test("PAP-2488 native current contact editor preserves DSA, selected identity and ordinary edit authority", () => {
  assert.match(source, /<CurrentProfile key=\{selectionKey\}/);
  assert.match(source, /snapshot\?\.status === "active" && session\?\.context\.authorize\("staff.record.update"\)/);
  assert.match(source, /field !== "email" && field !== "currentAddress"/);
  assert.match(source, /className="pds-direct-field" data-pds-appearance="underline"/);
  assert.match(source, /<BoProperties authority items=/);
  assert.match(source, /e\.key === "Enter"/);
  assert.match(source, /e\.key === "Escape"/);
  assert.doesNotMatch(source, /<button|localStorage|sessionStorage|StaffDossierInlineM1Fixture/);
});
test("PAP-2488 current contact command serializes saves, verifies readback, discards uncertain result and aborts selection", () => {
  assert.match(source, /pending \|\| !session \|\| !snapshot \|\| !editable\(\)/);
  assert.match(source, /snapshot = await saveNativeStaffContact/);
  assert.match(source, /snapshot = undefined;\s*saveSession\.dispose\(\)/);
  assert.match(source, /"unverified"/);
  assert.match(source, /active = false; command\.current = null; controller\.abort\(\); session\?\.dispose\(\)/);
  assert.match(source, /key=\{field \+ state\.profile\.staffUpdatedAt\}/);
});
