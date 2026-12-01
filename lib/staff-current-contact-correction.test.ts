import test from "node:test";
import assert from "node:assert/strict";
import { BO_STAGING_HOSTNAME, BO_HOSTNAME, HO_STAGING_HOSTNAME, TOS_STAGING_HOSTNAME, decideHostBoundary } from "./host-boundary";
import { handleStaffCurrentContactCorrection, type StaffCurrentContactEnv } from "./bo-staff-current-contact-handler";
import { decodeStaffContactCorrectionReceipt, parseStaffContactCorrection } from "./staff-current-contact-correction";
import type { BoAccessRequest } from "./bo-core";

const id = (n: number) => "019d1000-0001-7000-8000-" + String(n).padStart(12, "0");
const staffMemberId = id(1), selectedCenterId = id(2), actorId = id(3);
const path = "workforce/staff-records/" + staffMemberId + "/current-contact-correction";
const origin = "https://" + BO_STAGING_HOSTNAME, url = origin + "/api/bo/" + path + "?centerId=" + selectedCenterId;
const input = { field: "currentAddress", expectedStaffUpdatedAt: "2026-12-01T09:00:00.000Z", expectedValue: null, value: "Synthetic address" } as const;
const receipt = { staffMemberId, selectedCenterId, field: input.field, staffUpdatedAt: "2026-12-01T09:00:00.001Z", changed: true };
const headers = { origin, "content-type": "application/json", "x-pino-expected-actor": actorId, cookie: "pino_staff_password_session=synthetic-contact" };
function req(overrides: Record<string, string> = {}, target = url, body: unknown = input, method = "POST") {
  return new Request(target, { method, headers: { ...headers, ...overrides }, ...(method === "POST" ? { body: JSON.stringify(body) } : {}) });
}
function fixture(data: unknown = receipt, status = 200, actualActor = actorId, appEnv = "staging") {
  const calls: BoAccessRequest[] = [];
  const env: StaffCurrentContactEnv = { APP_ENV: appEnv, PINO_BO_CORE: { async executeWithStaffPassword(request, token) {
    assert.equal(token, "synthetic-contact"); calls.push(request);
    return request.path === "context" ? { status: 200, body: { data: { userId: actualActor, surface: "BO", entitled: true } }, requestId: "context" } :
      { status, body: status === 200 ? { data } : { error: { message: "private upstream details" } }, requestId: "correction" };
  } } };
  return { calls, env };
}
test("exact staging BO POST ingress denies malformed descendants and other methods/hosts", () => {
  const p = "/api/bo/" + path;
  assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME, p, "POST"), { action: "next" });
  for (const host of [BO_HOSTNAME, HO_STAGING_HOSTNAME, TOS_STAGING_HOSTNAME, "localhost"])
    assert.deepEqual(decideHostBoundary(host, p, "POST"), { action: "not_found" });
  for (const method of ["GET", "PATCH", "DELETE", "HEAD"])
    assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME, p, method), { action: "not_found" });
  for (const malformed of [p + "/extra", p.replace(staffMemberId, "bad"), p.toUpperCase()])
    assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME, malformed, "POST"), { action: "not_found" });
});
test("same credential verifies actor, forwards exact CAS once, returns typed no-store receipt", async () => {
  const f = fixture();
  const result = await handleStaffCurrentContactCorrection(req(), f.env);
  assert.equal(result.status, 200); assert.equal(result.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await result.json(), { data: receipt });
  assert.deepEqual(f.calls, [{ method: "GET", path: "context" }, { method: "POST", path, resource: { centerId: selectedCenterId }, body: input }]);
});
test("denied host, scope, origin, support, unexpected fields, wrong actor and method do not mutate", async () => {
  const denied = [req({ origin: "https://other.invalid" }), req({ "sec-fetch-site": "cross-site" }),
    req({ cookie: headers.cookie + "; pino_support_session=synthetic" }), req({ "x-pino-expected-actor": "bad" }),
    req({ "idempotency-key": "unexpected" }), req({}, url + "&centerId=" + id(8)),
    req({}, url, { ...input, password: "synthetic" }), req({}, url, { ...input, field: "bank" }),
    req({}, url.replace(BO_STAGING_HOSTNAME, BO_HOSTNAME)), req({}, url, input, "GET"),
    req({}, url, { ...input, value: "x".repeat(33000) })];
  for (const request of denied) {
    const f = fixture(); const result = await handleStaffCurrentContactCorrection(request, f.env);
    assert.ok([400, 403, 404, 405].includes(result.status)); assert.equal(f.calls.length, 0);
  }
  const mismatch = fixture(receipt, 200, id(8));
  assert.equal((await handleStaffCurrentContactCorrection(req(), mismatch.env)).status, 403);
  assert.equal(mismatch.calls.length, 1);
  const prod = fixture(receipt, 200, actorId, "production");
  assert.equal((await handleStaffCurrentContactCorrection(req(), prod.env)).status, 404);
  assert.equal(prod.calls.length, 0);
});
test("stale CAS is sanitized and not retried; unverified receipt denied", async () => {
  const stale = fixture(null, 409);
  const response = await handleStaffCurrentContactCorrection(req(), stale.env);
  assert.equal(response.status, 409); assert.doesNotMatch(await response.text(), /private upstream details/);
  assert.equal(stale.calls.length, 2);
  for (const invalid of [{ ...receipt, selectedCenterId: id(9) }, { ...receipt, staffUpdatedAt: input.expectedStaffUpdatedAt }, { ...receipt, value: "synthetic" }]) {
    const f = fixture(invalid); assert.equal((await handleStaffCurrentContactCorrection(req(), f.env)).status, 502);
  }
  assert.deepEqual(decodeStaffContactCorrectionReceipt({ ...receipt, changed: false, staffUpdatedAt: input.expectedStaffUpdatedAt }, staffMemberId, selectedCenterId, input),
    { ...receipt, changed: false, staffUpdatedAt: input.expectedStaffUpdatedAt });
  assert.throws(() => parseStaffContactCorrection({ ...input, field: "email", value: null }));
});
