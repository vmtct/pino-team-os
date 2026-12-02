import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { currentStaffBirthLabel, currentStaffProperties } from "./staff-current-profile-presentation";
import type { StaffCurrentProfile } from "./staff-current-profile-read";

const id = (n: number) => "019d1000-0001-7000-8000-" + String(n).padStart(12, "0");
const person: NonNullable<StaffCurrentProfile["person"]> = {
  personId: id(3), fullName: "Synthetic canonical person", mobile: "0000", gender: "FEMALE",
  birthPrecision: "YEAR_ONLY", birthYear: 2000, birthMonth: null, birthDay: null, version: 1,
};
const profile: StaffCurrentProfile = { staffMemberId: id(1), selectedCenterId: id(2), status: "active",
  directoryLabel: "Synthetic directory label", email: "staff@example.invalid", currentAddress: "Synthetic address",
  staffUpdatedAt: "2026-12-01T09:00:00Z", person };
test("PAP-2488 preserves unknown, year, month and full-date precision", () => {
  assert.equal(currentStaffBirthLabel(null), null);
  assert.equal(currentStaffBirthLabel({ ...person, birthPrecision: "UNKNOWN", birthYear: null }), null);
  assert.equal(currentStaffBirthLabel(person), "2000");
  assert.equal(currentStaffBirthLabel({ ...person, birthPrecision: "YEAR_MONTH", birthMonth: 2 }), "02/2000");
  assert.equal(currentStaffBirthLabel({ ...person, birthPrecision: "FULL_DATE", birthMonth: 2, birthDay: 29 }), "29/02/2000");
});
test("PAP-2488 current properties use canonical Person and Staff fields only, never fallback", () => {
  const values = Object.fromEntries(currentStaffProperties(profile).map(item => [item.key, item.value]));
  assert.deepEqual(values, { fullName: person.fullName, email: profile.email, mobile: person.mobile,
    birthDate: "2000", gender: "Nữ", currentAddress: profile.currentAddress });
  assert.deepEqual(Object.fromEntries(currentStaffProperties({ ...profile, person: null }).map(item => [item.key, item.value])),
    { fullName: null, email: profile.email, mobile: null, birthDate: null, gender: null, currentAddress: profile.currentAddress });
  assert.equal(currentStaffProperties({ ...profile, person: { ...person, gender: "MALE" } }).find(item => item.key === "gender")?.value, "Nam");
});
test("PAP-2488 native current read uses PINO properties and scoped read lifecycle and only the admitted contact command", () => {
  const source = readFileSync(new URL("../app/bo/workforce/staffs/StaffCurrentProfileLiveRead.tsx", import.meta.url), "utf8");
  assert.match(source, /readNativeCurrentStaffProfile\(/);
  assert.match(source, /<CurrentProfile key=\{selectionKey\}/);
  assert.match(source, /candidate\.staffMemberId === selection\.staffMemberId && candidate\.selectedCenterId === selection\.selectedCenterId/);
  assert.match(source, /active = false; command\.current = null; controller\.abort\(\); session\?\.dispose\(\)/);
  assert.match(source, /<BoProperties authority items=\{currentStaffProperties\(state\.profile\)\.map/);
  assert.match(source, /state\.profile\.person === null/);
  assert.doesNotMatch(source, /<button|localStorage|sessionStorage|readNativeStaffDossier|method:\s*["'](?:POST|PATCH|PUT|DELETE)/);
});
