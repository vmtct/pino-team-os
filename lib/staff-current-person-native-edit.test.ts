import test from "node:test";
import assert from "node:assert/strict";
import { nativePersonValue, saveNativeStaffPerson } from "./staff-current-person-native-edit";
import { surfaceSession } from "./workspace-adapters/session";
import type { StaffCurrentProfile } from "./staff-current-profile-read";
import type { StaffPersonField } from "./staff-current-person-correction";

const id = (n: number) => "019d1000-0001-7000-8000-" + String(n).padStart(12, "0");
const actorId = id(10), centerId = id(2), staffMemberId = id(1), personId = id(3);
const person = { personId, version: 4, fullName: "Synthetic before", mobile: null, gender: "FEMALE" as const,
  birthPrecision: "YEAR_ONLY" as const, birthYear: 2000, birthMonth: null, birthDay: null };
const snapshot: StaffCurrentProfile = { staffMemberId, selectedCenterId: centerId, status: "active", directoryLabel: "Synthetic",
  email: "before@example.invalid", currentAddress: null, staffUpdatedAt: "2026-12-01T09:00:00Z", person };
const grants = ["team.bo.access", "staff.record.view", "staff.record.update"];

test("native Person DOB preserves partial precision and encodes only a complete explicit date", () => {
  assert.equal(nativePersonValue(person, "birthDate"), null);
  assert.equal(nativePersonValue({ ...person, birthPrecision: "YEAR_MONTH", birthMonth: 2 }, "birthDate"), null);
  assert.equal(nativePersonValue({ ...person, birthPrecision: "FULL_DATE", birthMonth: 2, birthDay: 29 }, "birthDate"), "2000-02-29");
});

test("native Person correction sends exact one CAS, then verifies actor, scope, Person link, version and field readback", async () => {
  const cases: { field: StaffPersonField; rawValue: string | null; value: string | null; patch: Partial<NonNullable<StaffCurrentProfile["person"]>> }[] = [
    { field: "fullName", rawValue: " Synthetic next ", value: "Synthetic next", patch: { fullName: "Synthetic next" } },
    { field: "mobile", rawValue: "090 123 4567", value: "+84901234567", patch: { mobile: "+84901234567" } },
    { field: "gender", rawValue: null, value: null, patch: { gender: null } },
    { field: "birthDate", rawValue: "2000-02-29", value: "2000-02-29", patch: { birthPrecision: "FULL_DATE", birthYear: 2000, birthMonth: 2, birthDay: 29 } },
    { field: "birthDate", rawValue: null, value: null, patch: { birthPrecision: "UNKNOWN", birthYear: null, birthMonth: null, birthDay: null } },
  ];
  for (const item of cases) {
    for (const mode of ["ok", "wrongActor", "wrongCenter", "missingEdit", "unlinked", "stale", "lateRevoked", "selectionChanged", "wrongReceipt", "wrongPerson", "wrongVersion", "readbackDrift", "transportFailure"] as const) {
      let posts = 0, reads = 0;
      const json = (data: unknown) => Response.json({ data });
      const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => {
        const parsed = new URL(String(url));
        assert.equal(parsed.origin, "https://bo.staging.pinohouse.art");
        assert.equal(init?.cache, "no-store"); assert.equal(init?.credentials, "same-origin");
        if (parsed.pathname === "/api/bo/context") return json({ surface: "BO", entitled: true,
          userId: mode === "wrongActor" ? id(99) : actorId,
          permissionKeys: mode === "missingEdit" || (mode === "lateRevoked" && posts > 0) ? grants.slice(0, 2) : grants });
        if (parsed.pathname === "/api/bo/centers") return json([{ id: mode === "wrongCenter" ? id(99) : centerId }]);
        assert.equal(parsed.search, "?centerId=" + centerId);
        if (parsed.pathname.endsWith("/current-person-correction")) {
          posts++; assert.equal(init?.method, "POST");
          const headers = new Headers(init?.headers);
          assert.equal(headers.get("x-pino-expected-actor"), actorId);
          assert.equal(headers.has("authorization"), false); assert.equal(headers.has("idempotency-key"), false);
          assert.deepEqual(JSON.parse(String(init?.body)), { field: item.field, value: item.value, expectedPersonId: personId, expectedPersonVersion: 4 });
          if (mode === "stale") return Response.json({ error: { code: "CONFLICT" } }, { status: 409 });
          if (mode === "transportFailure") throw Error("synthetic network failure");
          return json({ staffMemberId, selectedCenterId: centerId, personId: mode === "wrongReceipt" ? id(99) : personId,
            personVersion: 5, field: item.field, changed: true });
        }
        assert.equal(parsed.pathname, "/api/bo/workforce/staff-records/" + staffMemberId + "/current-profile");
        assert.equal(init?.method, "GET"); reads++;
        return json({ ...snapshot, person: { ...person, ...(mode === "readbackDrift" ? {} : item.patch),
          personId: mode === "wrongPerson" ? id(99) : personId, version: mode === "wrongVersion" ? 6 : 5 } });
      }) as typeof fetch;
      const session = surfaceSession("BO", "https://bo.staging.pinohouse.art", fetcher, { id: centerId, source: "centers" });
      try {
        const run = saveNativeStaffPerson({ session, actorId, snapshot: mode === "unlinked" ? { ...snapshot, person: null } : snapshot,
          field: item.field, rawValue: item.rawValue, signal: new AbortController().signal,
          isCurrentSelection: () => !(mode === "selectionChanged" && posts > 0) });
        if (mode === "ok") {
          const saved = await run; assert.equal(saved.person?.version, 5); assert.equal(nativePersonValue(saved.person!, item.field), item.value);
        } else await assert.rejects(run);
        assert.equal(posts, ["wrongActor", "wrongCenter", "missingEdit", "unlinked"].includes(mode) ? 0 : 1);
        assert.equal(reads, ["ok", "wrongPerson", "wrongVersion", "readbackDrift"].includes(mode) ? 1 : 0);
      } finally { session.dispose(); }
    }
  }
});
