import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import test from "node:test";

const read = (path: string) => readFileSync(new URL("../" + path, import.meta.url), "utf8");

test("PAP-2488 live Staff dossier uses canonical Full Detail and preserves ephemeral review", () => {
  const entry = read("app/bo/workforce/staffs/StaffDirectoryLiveEntry.tsx");
  const workspace = read("app/bo/components/registration/BoRegistrationWorkspace.tsx");
  const detail = read("app/bo/components/registration/BoFullDetail.tsx");
  assert.match(entry, /staffDetailLive:\s*\(record, requested\)/);
  assert.match(entry, /validCenter && requested\.centerId === selected/);
  assert.match(entry, /key=\{JSON\.stringify\(\[actorId, selected, centerSource, record\.id\]\)\}/);
  assert.match(workspace, /!ho && source\.ephemeral !== true && moduleKey === "staffs"/);
  assert.match(workspace, /source\.ephemeral===true&&moduleKey==="staffs"&&source\.staffDetailReview/);
  assert.match(detail, /activeTab === "Detail" && moduleKey === "staffs" && !staffReviewOnly \? staffDetailLiveContent/);
  assert.match(detail, /moduleKey === "staffs" && staffReviewOnly && staffDetailContent/);
});

test("PAP-2488 original dossier read retains selected actor/Center/record fencing and does not invent edit or document capability", () => {
  const component = read("app/bo/workforce/staffs/StaffDossierLiveRead.tsx");
  assert.match(component, /readNativeStaffDossier\(/);
  assert.match(component, /result\?\.key === selectionKey/);
  assert.match(component, /candidate\.staffMemberId === selection\.staffMemberId && candidate\.selectedCenterId === selection\.selectedCenterId/);
  assert.match(component, /active = false; controller\.abort\(\); session\?\.dispose\(\)/);
  assert.match(component, /state\.dossier\.status === "AVAILABLE"/);
  assert.match(component, /state\.dossier\.status === "AMBIGUOUS"/);
  assert.match(component, /row\.governmentIdNumber/);
  assert.match(component, /row\.bankAccountNumber/);
  assert.doesNotMatch(component, /<input|<button|<img|<Image|localStorage|sessionStorage|StaffDossierInlineM1Fixture|method:\s*["'](?:POST|PATCH|PUT|DELETE)/);
});

test("PAP-2488 native Staff Detail mounts current and immutable original sections with independent selected-record keys", () => {
  const entry = read("app/bo/workforce/staffs/StaffDirectoryLiveEntry.tsx");
  assert.match(entry, /staffDetailLive:\s*\(record, requested\) => validCenter && requested\.centerId === selected/);
  assert.match(entry, /<StaffCurrentProfileLiveRead key=\{JSON\.stringify\(\["current", actorId, selected, centerSource, record\.id\]\)\} actorId=\{actorId\} staffMemberId=\{record\.id\} centerId=\{selected\} centerSource=\{centerSource\}/);
  assert.match(entry, /<StaffDossierLiveRead key=\{JSON\.stringify\(\[actorId, selected, centerSource, record\.id\]\)\} actorId=\{actorId\} staffMemberId=\{record\.id\} centerId=\{selected\} centerSource=\{centerSource\}/);
  assert.ok(entry.indexOf("<StaffCurrentProfileLiveRead") < entry.indexOf("<StaffDossierLiveRead"));
});
