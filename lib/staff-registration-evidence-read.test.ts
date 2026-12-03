import test from "node:test";
import assert from "node:assert/strict";
import { surfaceSession } from "./workspace-adapters/session";
import { decodeApprovedRegistrationEvidence, readApprovedRegistrationEvidence, decodeRegistrationEvidenceLink, readSelectedRegistrationDossier } from "./staff-registration-evidence-read";

const id = (n: number) => "019d1000-0001-7000-8000-" + String(n).padStart(12, "0");
const selection = { staffMemberId: id(1), registrationId: id(2), selectedCenterId: id(3) };
const ACTOR = "synthetic-review-actor";
const AT = "2026-12-01T08:00:00Z";
const seed = () => ({
  ...selection, submittedAt: AT, registrationVersion: 1, consentAccepted: null,
  original: { legalName: "Synthetic original", email: "staff@example.invalid", mobile: null,
    dateOfBirth: null, gender: null, currentAddress: null, governmentIdNumber: null,
    bankName: null, bankAccountNumber: null, bankAccountHolder: null, bankBranch: null },
  documents: [{ id: id(4), side: "front", mimeType: "image/png", byteSize: 1, createdAt: AT }],
});
test("PAP-2488 exact original evidence, unknown consent/gender and private document metadata", () => {
  const data = seed();
  const result = decodeApprovedRegistrationEvidence(data, selection);
  assert.deepEqual(result, data);
  const affirmative = { ...data, consentAccepted: true };
  assert.deepEqual(decodeApprovedRegistrationEvidence(affirmative, selection), affirmative);
  assert.notEqual(result.original, data.original);
  assert.notEqual(result.documents, data.documents);
  assert.deepEqual(decodeApprovedRegistrationEvidence({ ...data, documentMetadataAuthorized: true }, selection), { ...data, documentMetadataAuthorized: true });
  const scalar = { ...data, documents: [], documentMetadataAuthorized: false };
  assert.deepEqual(decodeApprovedRegistrationEvidence(scalar, selection), scalar);
});
test("PAP-2488 accepts only canonical submitted gender or historical null", () => {
  for (const gender of ["MALE", "FEMALE", null] as const) {
    const data = seed();
    const raw = { ...data, original: { ...data.original, gender } };
    assert.deepEqual(decodeApprovedRegistrationEvidence(raw, selection), raw);
  }
});
test("PAP-2488 wrong Staff/registration/Center fails closed", () => {
  for (const key of ["staffMemberId", "registrationId", "selectedCenterId"] as const)
    assert.throws(() => decodeApprovedRegistrationEvidence({ ...seed(), [key]: id(9) }, selection));
});
test("PAP-2488 rejects extra fields, invalid metadata and invented historical facts", () => {
  const data = seed();
  for (const raw of [
    { ...data, password: "synthetic-only" },
    { ...data, documentMetadataAuthorized: "false" },
    { ...data, documentMetadataAuthorized: false },
    { ...data, consentAccepted: false },
    { ...data, consentAccepted: "true" },
    { ...data, consentAccepted: 1 },
    { ...data, registrationVersion: 0 },
    ...["female", "", "OTHER", false, 1, undefined, {}, ["MALE"]].map(gender => ({ ...data, original: { ...data.original, gender } })),
    { ...data, original: { ...data.original, extra: "synthetic" } },
    { ...data, documents: [{ ...data.documents[0], objectKey: "synthetic" }] },
    { ...data, documents: [{ ...data.documents[0], byteSize: 0 }] },
    { ...data, documents: [{ ...data.documents[0], mimeType: "text/html" }] },
    { ...data, documents: [...data.documents, { ...data.documents[0], id: id(5) }] },
    { ...data, documents: [...data.documents, { ...data.documents[0], side: "back" }] },
  ]) assert.throws(() => decodeApprovedRegistrationEvidence(raw, selection));
});
function fixture(options: { foreignActor?: boolean; foreignCenter?: boolean; noGrant?: boolean; noRecordGrant?: boolean; route?: boolean;
  revokeAfterRead?: boolean; revokeRecordAfterRead?: boolean; swapAfterRead?: boolean; changeCenterAfterRead?: boolean;
  routeDrift?: boolean; abortAfterRead?: boolean; foreignRecord?: boolean } = {}) {
  let reads = 0, current = options.route !== false;
  const controller = new AbortController(), calls: string[] = [];
  const json = (data: unknown) => new Response(JSON.stringify({ data }), { status: 200 });
  const fetcher = (async (input: RequestInfo | URL, init?: RequestInit) => {
    const path = new URL(String(input)).pathname;
    calls.push(path);
    assert.equal(init?.credentials, "same-origin");
    if (path === "/api/bo/context") return json({ surface: "BO", entitled: true,
      userId: options.foreignActor || options.swapAfterRead && reads ? "other-synthetic-actor" : ACTOR,
      permissionKeys: ["team.bo.access", ...(!options.noRecordGrant && !(options.revokeRecordAfterRead && reads) ? ["staff.record.view"] : []), ...(!options.noGrant && !(options.revokeAfterRead && reads) ? ["staff.record.private.view"] : [])] });
    assert.equal(path, "/api/bo/centers");
    return json([{ id: options.foreignCenter || options.changeCenterAfterRead && reads ? id(9) : selection.selectedCenterId }]);
  }) as typeof fetch;
  const session = surfaceSession("BO", "https://bo.staging.pinohouse.art", fetcher, { id: selection.selectedCenterId, source: "centers" });
  const run = () => readApprovedRegistrationEvidence({ session, actorId: ACTOR, selection,
    signal: controller.signal, isCurrentSelection: target => current && target.staffMemberId === selection.staffMemberId,
    load: async (target, signal) => {
      assert.deepEqual(target, selection); assert.equal(signal, controller.signal);
      reads++;
      if (options.routeDrift) current = false;
      if (options.abortAfterRead) controller.abort();
      return options.foreignRecord ? { ...seed(), registrationId: id(9) } : seed();
    },
  });
  return { run, reads: () => reads, calls, session };
}
test("PAP-2488 verifies existing actor and Center both sides of exact injected read", async () => {
  const f = fixture();
  assert.deepEqual(await f.run(), seed());
  assert.deepEqual(f.calls, ["/api/bo/context", "/api/bo/centers", "/api/bo/context", "/api/bo/centers"]);
  assert.equal(f.reads(), 1);
  f.session.dispose();
});
test("PAP-2488 no authorized selection or grant means no dossier read", async () => {
  for (const options of [{ foreignActor: true }, { foreignCenter: true }, { noRecordGrant: true }, { route: false }]) {
    const f = fixture(options); await assert.rejects(f.run()); assert.equal(f.reads(), 0); f.session.dispose();
  }
});
test("PAP-2488 rejects late identity, Center, grant, selection or abort changes", async () => {
  for (const options of [{ revokeRecordAfterRead: true }, { swapAfterRead: true }, { changeCenterAfterRead: true },
    { routeDrift: true }, { abortAfterRead: true }, { foreignRecord: true }]) {
    const f = fixture(options); await assert.rejects(f.run()); assert.equal(f.reads(), 1); f.session.dispose();
  }
});

test("PAP-2486 ordinary Staff reader retains scalar original evidence and late document revocation removes metadata", async () => {
  for (const options of [{ noGrant: true }, { revokeAfterRead: true }]) {
    const f = fixture(options);
    try {
      assert.deepEqual(await f.run(), { ...seed(), documentMetadataAuthorized: false, documents: [] });
      assert.equal(f.reads(), 1);
    } finally { f.session.dispose(); }
  }
});
const selectedStaff = { staffMemberId: selection.staffMemberId, selectedCenterId: selection.selectedCenterId };
const linkSeed = () => ({ ...selectedStaff, status: "AVAILABLE", registrationId: selection.registrationId, registrationVersion: 1 });
test("PAP-2488 canonical link only returns an exact uniquely bound identifier", () => {
  assert.deepEqual(decodeRegistrationEvidenceLink(linkSeed(), selectedStaff), linkSeed());
  for (const status of ["UNAVAILABLE", "AMBIGUOUS"]) {
    const absent = { ...selectedStaff, status, registrationId: null, registrationVersion: null };
    assert.deepEqual(decodeRegistrationEvidenceLink(absent, selectedStaff), absent);
    assert.throws(() => decodeRegistrationEvidenceLink({ ...linkSeed(), status }, selectedStaff));
  }
  for (const raw of [{ ...linkSeed(), selectedCenterId: id(9) }, { ...linkSeed(), staffMemberId: id(9) },
    { ...linkSeed(), registrationId: null }, { ...linkSeed(), registrationVersion: 0 }, { ...linkSeed(), extra: "synthetic" }])
    assert.throws(() => decodeRegistrationEvidenceLink(raw, selectedStaff));
});
test("PAP-2488 unavailable or ambiguous link never invokes original evidence port", async () => {
  for (const status of ["UNAVAILABLE", "AMBIGUOUS"] as const) {
    const f = fixture();
    try {
      assert.deepEqual(await readSelectedRegistrationDossier({
        session: f.session, actorId: ACTOR, selection: selectedStaff, signal: new AbortController().signal,
        isCurrentSelection: () => true,
        loadLink: async () => ({ ...selectedStaff, status, registrationId: null, registrationVersion: null }),
        loadEvidence: async () => { throw new Error("must not read dossier"); },
      }), { status, evidence: null });
    } finally { f.session.dispose(); }
  }
});
test("PAP-2488 selected dossier rechecks exact link version and ambiguity before returning", async () => {
  for (const mode of ["stable", "ordinary-only", "version-drift", "link-drift", "ambiguous", "missing-ordinary"] as const) {
    const f = fixture({ noRecordGrant: mode === "missing-ordinary", noGrant: mode === "ordinary-only" });
    let linkReads = 0, evidenceReads = 0;
    try {
      const run = readSelectedRegistrationDossier({
        session: f.session, actorId: ACTOR, selection: selectedStaff, signal: new AbortController().signal,
        isCurrentSelection: () => true,
        loadLink: async () => {
          linkReads++;
          if (linkReads === 2 && mode === "link-drift") return { ...linkSeed(), registrationId: id(9) };
          if (linkReads === 2 && mode === "ambiguous") return { ...selectedStaff, status: "AMBIGUOUS", registrationId: null, registrationVersion: null };
          return linkSeed();
        },
        loadEvidence: async target => {
          evidenceReads++; assert.deepEqual(target, selection);
          return { ...seed(), registrationVersion: mode === "version-drift" ? 2 : 1 };
        },
      });
      if (mode === "stable" || mode === "ordinary-only") {
        const expected = mode === "ordinary-only" ? { ...seed(), documentMetadataAuthorized: false, documents: [] } : seed();
        assert.deepEqual(await run, { status: "AVAILABLE", evidence: expected });
        assert.equal(linkReads, 2); assert.equal(evidenceReads, 1);
      } else {
        await assert.rejects(run);
        if (mode === "missing-ordinary") { assert.equal(linkReads, 0); assert.equal(evidenceReads, 0); }
      }
    } finally { f.session.dispose(); }
  }
});
