import test from "node:test";
import assert from "node:assert/strict";
import { normalizeNativeContact, saveNativeStaffContact } from "./staff-current-contact-native-edit";
import { surfaceSession } from "./workspace-adapters/session";
import type { StaffCurrentProfile } from "./staff-current-profile-read";

const id = (n: number) => "019d1000-0001-7000-8000-" + String(n).padStart(12, "0");
const actorId = id(10), centerId = id(2), staffMemberId = id(1);
const snapshot: StaffCurrentProfile = { staffMemberId, selectedCenterId: centerId, status: "active", directoryLabel: "Synthetic",
  email: "before@example.invalid", currentAddress: null, staffUpdatedAt: "2026-12-01T09:00:00Z", person: null };
const changedAt = "2026-12-01T09:00:01Z";
const grants = ["team.bo.access", "staff.record.view", "staff.record.update"];

test("native Staff correction normalizes only email/address and rejects invalid values", () => {
  assert.equal(normalizeNativeContact("email", "  NEXT@EXAMPLE.INVALID "), "next@example.invalid");
  assert.equal(normalizeNativeContact("currentAddress", "  "), null);
  assert.equal(normalizeNativeContact("currentAddress", " Synthetic address "), "Synthetic address");
  assert.throws(() => normalizeNativeContact("email", ""));
  assert.throws(() => normalizeNativeContact("currentAddress", "x".repeat(501)));
});

test("native Staff correction sends one CAS, requires current actor and selected Center, verifies readback, never retries", async () => {
  for (const mode of ["ok", "wrongActor", "wrongCenter", "missingEdit", "stale", "lateRevoked", "selectionChanged", "wrongReceipt", "readbackDrift"] as const) {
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
      if (parsed.pathname === "/api/bo/workforce/staff-records/" + staffMemberId + "/current-contact-correction") {
        posts++;
        assert.equal(init?.method, "POST");
        const headers = new Headers(init?.headers);
        assert.equal(headers.get("x-pino-expected-actor"), actorId);
        assert.equal(headers.has("authorization"), false);
        assert.equal(headers.has("idempotency-key"), false);
        assert.deepEqual(JSON.parse(String(init?.body)), { field: "email", value: "next@example.invalid",
          expectedValue: snapshot.email, expectedStaffUpdatedAt: snapshot.staffUpdatedAt });
        if (mode === "stale") return Response.json({ error: { code: "STAFF_CONTACT_CORRECTION_FAILED" } }, { status: 409 });
        return json({ staffMemberId: mode === "wrongReceipt" ? id(99) : staffMemberId, selectedCenterId: centerId, field: "email", changed: true, staffUpdatedAt: changedAt });
      }
      assert.equal(parsed.pathname, "/api/bo/workforce/staff-records/" + staffMemberId + "/current-profile");
      assert.equal(init?.method, "GET"); reads++;
      return json({ ...snapshot, email: mode === "readbackDrift" ? "different@example.invalid" : "next@example.invalid", staffUpdatedAt: changedAt });
    }) as typeof fetch;
    const session = surfaceSession("BO", "https://bo.staging.pinohouse.art", fetcher, { id: centerId, source: "centers" });
    try {
      const run = saveNativeStaffContact({ session, actorId, snapshot, field: "email", rawValue: " NEXT@EXAMPLE.INVALID ",
        signal: new AbortController().signal, isCurrentSelection: () => !(mode === "selectionChanged" && posts > 0) });
      if (mode === "ok") assert.equal((await run).email, "next@example.invalid");
      else await assert.rejects(run);
      assert.equal(posts, ["wrongActor", "wrongCenter", "missingEdit"].includes(mode) ? 0 : 1);
      assert.equal(reads, ["ok", "readbackDrift"].includes(mode) ? 1 : 0);
    } finally { session.dispose(); }
  }
});
