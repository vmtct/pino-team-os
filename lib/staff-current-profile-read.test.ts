import test from "node:test";
import assert from "node:assert/strict";
import { BO_STAGING_HOSTNAME, BO_HOSTNAME, HO_STAGING_HOSTNAME, TOS_STAGING_HOSTNAME, decideHostBoundary } from "./host-boundary";
import { isOperationalReadPath } from "./bo-read-handler";
import { handleStaffCurrentProfileRead, type StaffCurrentProfileEnv } from "./bo-staff-current-profile-handler";
import { matchStaffCurrentProfilePath } from "./staff-current-profile-path";
import { decodeStaffCurrentProfile, readNativeCurrentStaffProfile } from "./staff-current-profile-read";
import { surfaceSession } from "./workspace-adapters/session";
import type { BoAccessRequest } from "./bo-core";

const id = (n: number) => "019d1000-0001-7000-8000-" + String(n).padStart(12, "0");
const selection = { staffMemberId: id(1), selectedCenterId: id(2) };
const path = "workforce/staff-records/" + selection.staffMemberId + "/current-profile";
const query = "?centerId=" + selection.selectedCenterId;
const person = { personId: id(3), fullName: "Synthetic Person", mobile: null, gender: "FEMALE", birthPrecision: "YEAR_ONLY",
  birthYear: 2000, birthMonth: null, birthDay: null, version: 1 };
const profile = { ...selection, status: "active", directoryLabel: "Synthetic Staff", email: "staff@example.invalid",
  currentAddress: null, staffUpdatedAt: "2026-12-01T09:00:00Z", person };
const cookie = "pino_staff_password_session=synthetic-profile-test";
function req(p = path, q = query, host = BO_STAGING_HOSTNAME, auth = cookie, method = "GET") {
  return new Request("https://" + host + "/api/bo/" + p + q, { method, headers: { cookie: auth } });
}
function fixture(data: unknown = profile, status = 200, appEnv = "staging") {
  const forwarded: BoAccessRequest[] = [];
  const env: StaffCurrentProfileEnv = { APP_ENV: appEnv, PINO_BO_CORE: { async executeWithStaffPassword(request, token) {
    assert.equal(token, "synthetic-profile-test"); forwarded.push(request);
    return { status, body: status === 200 ? { data } : { error: { message: "synthetic upstream detail" } }, requestId: "synthetic-request" };
  } } };
  return { env, forwarded };
}
test("PAP-2488 current profile host boundary is exact BO Staging GET only", () => {
  assert.equal(matchStaffCurrentProfilePath(path), selection.staffMemberId);
  assert.equal(matchStaffCurrentProfilePath(path + "/extra"), null);
  assert.equal(isOperationalReadPath(path), false);
  assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME, "/api/bo/" + path, "GET"), { action: "next" });
  for (const host of [BO_HOSTNAME, HO_STAGING_HOSTNAME, TOS_STAGING_HOSTNAME, "localhost", "join.pinohouse.art"])
    assert.deepEqual(decideHostBoundary(host, "/api/bo/" + path, "GET"), { action: "not_found" });
  for (const method of ["POST", "PATCH", "DELETE", "HEAD"])
    assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME, "/api/bo/" + path, method), { action: "not_found" });
});
test("PAP-2488 current profile exact fields, valid partial birth and no private or credential data", () => {
  assert.deepEqual(decodeStaffCurrentProfile(profile, selection), profile);
  assert.deepEqual(decodeStaffCurrentProfile({ ...profile, person: null }, selection).person, null);
  for (const invalid of [{ ...profile, staffMemberId: id(9) }, { ...profile, selectedCenterId: id(9) },
    { ...profile, password: "synthetic" }, { ...profile, bankAccountNumber: "synthetic" },
    { ...profile, person: { ...person, pinHash: "synthetic" } }, { ...profile, person: { ...person, birthMonth: 1 } },
    { ...profile, person: { ...person, birthPrecision: "FULL_DATE", birthYear: 2001, birthMonth: 2, birthDay: 29 } }])
    assert.throws(() => decodeStaffCurrentProfile(invalid, selection));
});
test("PAP-2488 BFF forwards exact Center and target, returns only verified no-store profile", async () => {
  const f = fixture();
  const result = await handleStaffCurrentProfileRead(req(), f.env);
  assert.equal(result.status, 200); assert.equal(result.headers.get("cache-control"), "private, no-store");
  assert.deepEqual(await result.json(), { data: profile });
  assert.deepEqual(f.forwarded, [{ method: "GET", path, resource: { centerId: selection.selectedCenterId } }]);
});
test("PAP-2488 BFF denies invalid scope/host/credential and unverified upstream projection", async () => {
  for (const [request, envName, expected] of [[req(path, ""), "staging", 400],
    [req(path, query + "&centerId=" + id(9)), "staging", 400], [req(path, query + "&actorId=forged"), "staging", 400],
    [req(path, query, BO_HOSTNAME), "staging", 404], [req(), "production", 404],
    [req(path, query, BO_STAGING_HOSTNAME, "pino_support_session=synthetic"), "staging", 401],
    [req(path, query, BO_STAGING_HOSTNAME, cookie, "POST"), "staging", 405]] as const) {
    const f = fixture(profile, 200, envName);
    assert.equal((await handleStaffCurrentProfileRead(request, f.env)).status, expected);
    assert.equal(f.forwarded.length, 0);
  }
  for (const f of [fixture({ ...profile, selectedCenterId: id(9) }), fixture({ ...profile, bankAccountNumber: "synthetic" }), fixture(null, 403)]) {
    const result = await handleStaffCurrentProfileRead(req(), f.env);
    assert.ok([403, 502].includes(result.status));
    assert.equal(result.headers.get("cache-control"), "private, no-store");
    assert.doesNotMatch(await result.text(), /synthetic upstream detail|bankAccountNumber/);
  }
});
test("PAP-2488 native read checks ordinary authorization before and after exact same-origin GET", async () => {
  for (const mode of ["ok", "wrongActor", "wrongCenter", "missing", "late", "selectionChanged"] as const) {
    const calls: string[] = [];
    let fetched = false;
    const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => {
      const parsed = new URL(String(url)); calls.push(parsed.pathname + parsed.search);
      assert.equal(init?.cache, "no-store"); assert.equal(init?.credentials, "same-origin");
      const json = (data: unknown) => Response.json({ data });
      if (parsed.pathname === "/api/bo/context") return json({ surface: "BO", entitled: true,
        userId: mode === "wrongActor" ? "foreign" : "synthetic-actor",
        permissionKeys: ["team.bo.access", ...(mode === "missing" || (mode === "late" && fetched) ? [] : ["staff.record.view"])] });
      if (parsed.pathname === "/api/bo/centers") return json([{ id: mode === "wrongCenter" ? id(9) : selection.selectedCenterId }]);
      assert.equal(parsed.pathname + parsed.search, "/api/bo/" + path + query); fetched = true; return json(profile);
    }) as typeof fetch;
    const session = surfaceSession("BO", "https://" + BO_STAGING_HOSTNAME, fetcher, { id: selection.selectedCenterId, source: "centers" });
    try {
      const run = readNativeCurrentStaffProfile({ session, actorId: "synthetic-actor", selection,
        signal: new AbortController().signal, isCurrentSelection: () => !(mode === "selectionChanged" && fetched) });
      if (mode === "ok") assert.deepEqual(await run, profile); else await assert.rejects(run);
      assert.equal(calls.filter(p => p === "/api/bo/" + path + query).length, ["ok", "late", "selectionChanged"].includes(mode) ? 1 : 0);
    } finally { session.dispose(); }
  }
});
