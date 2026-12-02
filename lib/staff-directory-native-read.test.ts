import test from "node:test";
import assert from "node:assert/strict";
import { surfaceSession } from "./workspace-adapters/session";
import { decodeNativeStaffDirectory, readNativeStaffDirectory, readNativeStaffDossier } from "./staff-directory-native-read";
const id = (n: number) => "019d1000-0001-7000-8000-" + String(n).padStart(12, "0");
const actorId = "synthetic-staff-reader";
const centerId = id(1), staffMemberId = id(2), registrationId = id(3);
const raw = { id: staffMemberId, displayLabel: "Synthetic Staff", status: "active", department: null, roleLabel: "Synthetic role" };
const list = "/api/bo/workforce/staff-records";
const link = list + "/" + staffMemberId + "/private/registration-link";
const dossier = list + "/" + staffMemberId + "/private/registrations/" + registrationId;
const query = "?centerId=" + centerId;
const evidence = { staffMemberId, selectedCenterId: centerId, registrationId, registrationVersion: 1,
  submittedAt: "2026-12-01T09:00:00Z", consentAccepted: null, original: { legalName: "Synthetic original",
    email: "synthetic@example.invalid", mobile: null, dateOfBirth: null, gender: null, currentAddress: null,
    governmentIdNumber: null, bankName: null, bankAccountNumber: null, bankAccountHolder: null, bankBranch: null }, documents: [] };

function fixture(mode: "ok" | "missing" | "late" | "wrongActor" | "foreign" | "ambiguous" | "denied" = "ok") {
  const calls: string[] = [];
  let read = false;
  const fetcher = (async (url: RequestInfo | URL, init?: RequestInit) => {
    const parsed = new URL(String(url));
    calls.push(parsed.pathname + parsed.search);
    assert.equal(init?.credentials, "same-origin");
    assert.equal(init?.cache, "no-store");
    const json = (data: unknown, status = 200) => Response.json({ data }, { status });
    if (parsed.pathname === "/api/bo/context") return json({ surface: "BO", entitled: true,
      userId: mode === "wrongActor" ? "other-actor" : actorId,
      permissionKeys: ["team.bo.access", "staff.record.private.view", ...(mode === "missing" || (mode === "late" && read) ? [] : ["staff.record.view"])] });
    if (parsed.pathname === "/api/bo/centers") return json([{ id: mode === "foreign" ? id(9) : centerId }]);
    assert.equal(parsed.search, query);
    read = true;
    if (mode === "denied") return json(null, 403);
    if (parsed.pathname === list) return json([raw]);
    if (parsed.pathname === link) return json({ staffMemberId, selectedCenterId: centerId,
      ...(mode === "ambiguous" ? { status: "AMBIGUOUS", registrationId: null, registrationVersion: null } :
        { status: "AVAILABLE", registrationId, registrationVersion: 1 }) });
    if (parsed.pathname === dossier) return json(evidence);
    throw new Error("Unexpected synthetic route");
  }) as typeof fetch;
  const session = surfaceSession("BO", "https://bo.staging.pinohouse.art", fetcher, { id: centerId, source: "centers" });
  return { session, calls };
}
test("PAP-1536 native projection preserves only authorized source fields, never invents audit or salary", () => {
  assert.deepEqual(decodeNativeStaffDirectory([raw]), [{ id: staffMemberId, name: raw.displayLabel,
    status: "active", department: null, role: "Synthetic role" }]);
  for (const bad of [[raw, raw], [{ ...raw, email: "synthetic@example.invalid" }], [{ ...raw, id: "foreign" }],
    [{ ...raw, status: "unknown" }], [{ ...raw, department: false }], [null], {}])
    assert.throws(() => decodeNativeStaffDirectory(bad));
});
test("PAP-1536 native Staff List only reads exact Center with actor proof on both sides", async () => {
  const f = fixture();
  try {
    assert.equal((await readNativeStaffDirectory({ session: f.session, actorId, centerId, signal: new AbortController().signal }))[0]?.id, staffMemberId);
    assert.deepEqual(f.calls, ["/api/bo/context", "/api/bo/centers", list + query, "/api/bo/context", "/api/bo/centers"]);
  } finally { f.session.dispose(); }
});
test("PAP-1536 absent or changed authorization rejects directory without broad fallback", async () => {
  for (const mode of ["missing", "wrongActor", "foreign", "late", "denied"] as const) {
    const f = fixture(mode);
    try {
      await assert.rejects(readNativeStaffDirectory({ session: f.session, actorId, centerId, signal: new AbortController().signal }));
      assert.equal(f.calls.filter(path => path.startsWith(list)).length, mode === "late" || mode === "denied" ? 1 : 0);
      assert.ok(!f.calls.includes(list));
    } finally { f.session.dispose(); }
  }
});
test("PAP-2488 native dossier port binds exact link and evidence using admitted same-origin GETs", async () => {
  for (const mode of ["ok", "ambiguous", "denied"] as const) {
    const f = fixture(mode);
    try {
      const run = readNativeStaffDossier({ session: f.session, actorId, selection: { staffMemberId, selectedCenterId: centerId },
        isCurrentSelection: () => true, signal: new AbortController().signal });
      if (mode === "denied") await assert.rejects(run);
      else if (mode === "ambiguous") assert.deepEqual(await run, { status: "AMBIGUOUS", evidence: null });
      else assert.deepEqual(await run, { status: "AVAILABLE", evidence });
      assert.deepEqual(f.calls.filter(path => path.startsWith(list)), mode === "ok" ? [link + query, dossier + query, link + query] : [link + query]);
    } finally { f.session.dispose(); }
  }
});
