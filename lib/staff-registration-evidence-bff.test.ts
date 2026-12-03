import test from "node:test";
import assert from "node:assert/strict";
import { BO_STAGING_HOSTNAME, BO_HOSTNAME, HO_STAGING_HOSTNAME, TOS_STAGING_HOSTNAME, decideHostBoundary } from "./host-boundary";
import { isOperationalReadPath } from "./bo-read-handler";
import { handleStaffRegistrationEvidenceRead, type StaffRegistrationEvidenceEnv } from "./bo-staff-registration-evidence-handler";
import { matchStaffRegistrationEvidencePath } from "./staff-registration-evidence-path";
import type { BoAccessRequest } from "./bo-core";

const id = (n: number) => "019d1000-0001-7000-8000-" + String(n).padStart(12, "0");
const selection = { staffMemberId: id(1), selectedCenterId: id(2) };
const registrationId = id(3);
const link = "workforce/staff-records/" + selection.staffMemberId + "/private/registration-link";
const dossier = "workforce/staff-records/" + selection.staffMemberId + "/private/registrations/" + registrationId;
const AT = "2026-12-01T09:00:00Z";
const linkBody = () => ({ ...selection, status: "AVAILABLE", registrationId, registrationVersion: 1 });
const dossierBody = () => ({ ...selection, registrationId, submittedAt: AT, registrationVersion: 1, consentAccepted: null,
  original: { legalName: "Synthetic original", email: "staff@example.invalid", mobile: null, dateOfBirth: null,
    gender: null, currentAddress: null, governmentIdNumber: null, bankName: null, bankAccountNumber: null, bankAccountHolder: null, bankBranch: null },
  documents: [{ id: id(4), side: "front", mimeType: "image/png", byteSize: 1, createdAt: AT }] });
const cookie = "pino_staff_password_session=synthetic-dossier-test";
function fixture(data: unknown, status = 200, appEnv = "staging") {
  const forwarded: BoAccessRequest[] = [];
  const env: StaffRegistrationEvidenceEnv = { APP_ENV: appEnv, PINO_BO_CORE: { async executeWithStaffPassword(request, token) {
    assert.equal(token, "synthetic-dossier-test");
    forwarded.push(request);
    return { status, body: status === 200 ? { data } : { error: { message: "synthetic upstream detail" } }, requestId: "synthetic-request" };
  } } };
  return { env, forwarded };
}
function req(path: string, query = "?centerId=" + selection.selectedCenterId, host = BO_STAGING_HOSTNAME, auth = cookie, method = "GET") {
  return new Request("https://" + host + "/api/bo/" + path + query, { method, headers: { cookie: auth } });
}

test("PAP-2488 exact original-evidence paths admitted only to BO Staging GET", () => {
  for (const path of [link, dossier]) {
    assert.ok(matchStaffRegistrationEvidencePath(path));
    assert.equal(isOperationalReadPath(path), false);
    assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME, "/api/bo/" + path, "GET"), { action: "next" });
    for (const host of [BO_HOSTNAME, HO_STAGING_HOSTNAME, TOS_STAGING_HOSTNAME, "localhost", "join.pinohouse.art"])
      assert.deepEqual(decideHostBoundary(host, "/api/bo/" + path, "GET"), { action: "not_found" });
    for (const method of ["POST", "PATCH", "DELETE", "HEAD"])
      assert.deepEqual(decideHostBoundary(BO_STAGING_HOSTNAME, "/api/bo/" + path, method), { action: "not_found" });
  }
  for (const path of [link + "/extra", dossier + "/documents", dossier.replace(registrationId, "not-an-id"), link.replace(selection.staffMemberId, "aaaaaaaa-aaaa-aaaa-aaaa-aaaaaaaaaaaa")]) {
    assert.equal(matchStaffRegistrationEvidencePath(path), null);
    assert.equal(isOperationalReadPath(path), false);
  }
});

test("PAP-2488 BFF forwards exactly one Center and exact record with private no-store projection", async () => {
  for (const [path, data] of [[link, linkBody()], [dossier, dossierBody()], [dossier, {...dossierBody(),original:{...dossierBody().original,gender:"MALE"}}], [dossier, {...dossierBody(),original:{...dossierBody().original,gender:"FEMALE"}}], [dossier, {...dossierBody(),consentAccepted:true}], [dossier, {...dossierBody(),documentMetadataAuthorized:true}], [dossier, {...dossierBody(),documents:[],documentMetadataAuthorized:false}]] as const) {
    const f = fixture(data);
    const response = await handleStaffRegistrationEvidenceRead(req(path), f.env);
    assert.equal(response.status, 200);
    assert.equal(response.headers.get("cache-control"), "private, no-store");
    assert.deepEqual(await response.json(), { data });
    assert.deepEqual(f.forwarded, [{ method: "GET", path, resource: { centerId: selection.selectedCenterId } }]);
  }
});

test("PAP-2488 BFF denies invalid context and claims before Core", async () => {
  for (const [request, appEnv, expected] of [
    [req(link, ""), "staging", 400],
    [req(link, "?centerId=" + selection.selectedCenterId + "&centerId=" + selection.selectedCenterId), "staging", 400],
    [req(link, "?centerId=" + selection.selectedCenterId + "&userId=forged"), "staging", 400],
    [req(link, "?centerId=ALL"), "staging", 400],
    [req(link, undefined, BO_HOSTNAME), "staging", 404],
    [req(link, undefined, HO_STAGING_HOSTNAME), "staging", 404],
    [req(link), "production", 404],
    [req(link, undefined, BO_STAGING_HOSTNAME, "pino_support_session=synthetic"), "staging", 401],
    [req(link, undefined, BO_STAGING_HOSTNAME, cookie, "POST"), "staging", 405],
  ] as const) {
    const f = fixture(linkBody(), 200, appEnv);
    const response = await handleStaffRegistrationEvidenceRead(request, f.env);
    assert.equal(response.status, expected);
    assert.equal(f.forwarded.length, 0);
  }
});

test("PAP-2488 BFF rejects unverified upstream identity and unexpected fields; preserves denied status", async () => {
  for (const [path, data] of [[link, { ...linkBody(), staffMemberId: id(9) }],
    [link, { ...linkBody(), status: "AMBIGUOUS" }], [dossier, { ...dossierBody(), password: "synthetic" }],
    [dossier, { ...dossierBody(), original: {...dossierBody().original, gender:"OTHER"} }], [dossier, { ...dossierBody(), registrationId: id(9) }], [dossier, { ...dossierBody(), documentMetadataAuthorized:false }], [dossier, { ...dossierBody(), documentMetadataAuthorized:"false" }]] as const) {
    const f = fixture(data);
    const response = await handleStaffRegistrationEvidenceRead(req(path), f.env);
    assert.equal(response.status, 502);
    assert.equal(Object.hasOwn(await response.json(), "data"), false);
    assert.equal(f.forwarded.length, 1);
  }
  const f = fixture(null, 403);
  const response = await handleStaffRegistrationEvidenceRead(req(dossier), f.env);
  assert.equal(response.status, 403);
  assert.equal(response.headers.get("cache-control"), "private, no-store");
  assert.doesNotMatch(await response.text(), /synthetic upstream detail/);
});
