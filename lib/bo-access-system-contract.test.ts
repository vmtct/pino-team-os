import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import { isOperationalReadPath } from "./bo-read-handler";
import { isAllowedPostPath, shouldReconcileTosAccess } from "./bo-write-handler";

const roleId = "0198d050-56c1-7ac5-b9ab-b0e45d912345";

test("BO Access System facade exposes only bounded administration paths", () => {
  for (const readPath of ["access/users", "access/roles", "access/permissions", "access/audit", `access/roles/${roleId}`]) assert.equal(isOperationalReadPath(readPath), true, readPath);
  for (const writePath of ["access/roles", `access/roles/${roleId}/duplicate`, `access/roles/${roleId}/update`, `access/roles/${roleId}/archive`, "access/assignments", "access/assignments/remove", "access/users/status"]) assert.equal(isAllowedPostPath(writePath), true, writePath);
  assert.equal(isOperationalReadPath("access/audit/export"), false);
  assert.equal(isAllowedPostPath(`access/roles/${roleId}/delete`), false);
  assert.equal(isAllowedPostPath("access/users/create"), false);
});

test("TOS perimeter reconciles entitlement-changing writes, not inert role copies", () => {
  assert.equal(shouldReconcileTosAccess(`access/roles/${roleId}/update`), true);
  assert.equal(shouldReconcileTosAccess(`access/roles/${roleId}/archive`), true);
  assert.equal(shouldReconcileTosAccess("access/assignments"), true);
  assert.equal(shouldReconcileTosAccess("access/assignments/remove"), true);
  assert.equal(shouldReconcileTosAccess(`workforce/staff-registration-requests/${roleId}/approve`), true);
  assert.equal(shouldReconcileTosAccess(`workforce/staff-registration-requests/${roleId}/reject`), false);
  assert.equal(shouldReconcileTosAccess("workforce/staff-registration-settings"), false);
  assert.equal(shouldReconcileTosAccess(`access/roles/${roleId}/duplicate`), false);
});
test("BO Staff surface renders the pending registration review queue", () => {
  const source = fs.readFileSync(path.join(process.cwd(), "app/bo/staff/page.tsx"), "utf8");
  assert.match(source, /<StaffRegistrationSection \/>/);
  const section = fs.readFileSync(path.join(process.cwd(), "app/bo/staff/StaffRegistrationSection.tsx"), "utf8");
  assert.match(section, /if\(mode==="founder"\)return <FounderStaffRegistrationReview\/>/);
  assert.match(section, /if\(!shareUrl\)return <><StaffRegistrationIntakeToggle\/><StaffRegistrationReviewQueue\/><\/>/);
  assert.match(section, /<StaffRegistrationReviewQueue toolbarActions=\{<><StaffRegistrationIntakeToggle compact\/>/);
  assert.match(section, /return <StaffCenterRegistrationReview embedded=\{embedded\}\/>/);
  const runtime = fs.readFileSync(path.join(process.cwd(), "app/bo/components/registration/BoRuntimeBoundary.tsx"), "utf8");
  const directory = fs.readFileSync(path.join(process.cwd(), "app/bo/workforce/staffs/StaffDirectoryWorkspace.tsx"), "utf8");
  const preview = fs.readFileSync(path.join(process.cwd(), "app/bo/workforce/staffs/StaffDirectoryReviewContent.tsx"), "utf8");
  assert.match(runtime, /<StaffDirectoryWorkspace/);
  assert.match(directory, /view==="register"\?<RegistrationContent tabs=\{tabs\} hideHeader=\{hideRegistrationHeader\}>\{registration\}/);
  assert.match(preview, /<CenterReview[^>]+service=\{review\}/);
  assert.doesNotMatch(section, /dossierReview=|embedded\|\|busy/);
  assert.match(section, /onClick=\{\(\)=>void review\("approve"\)\}/);
  assert.match(runtime, /<StaffRegistrationSection embedded \/>/);
  assert.match(section, /cause instanceof BoApiError&&cause.status===403/);
  assert.match(section, /if\(mode==="error"\)return <p role="alert">/);
  assert.match(section, /r.centerId!==centerId/);
  assert.match(section, /<BoDataGrid /);
  assert.match(section, /<BoDrawer /);
  assert.match(section, /busy=\{busy\} canClose=\{canClose\}/);
});
test("BO shell retires standalone Users/Roles while retaining System policy and audit", () => {
  const source = fs.readFileSync(path.join(process.cwd(), "app/bo/navigation.ts"), "utf8");
  assert.match(source, /label: "System"/);
  assert.doesNotMatch(source, /label: "Access"/);
  assert.doesNotMatch(source, /href: "\/bo\/system\/users"/);
  assert.doesNotMatch(source, /href: "\/bo\/system\/roles"/);
  assert.match(source, /label: "Policies"/);
  assert.match(source, /href: "\/bo\/system\/audit", label: "Audit"/);
});

test("BO Workforce policy surface exposes only canonical Center-scoped policy paths", () => {
  for (const readPath of ["policies/workforce/TIMEKEEPING_ELIGIBILITY/stream", "policies/workforce/AVAILABILITY_ELIGIBILITY/effective", "policies/delivery/future_reservation.v1/stream", "policies/delivery/future_reservation.v1/effective"]) assert.equal(isOperationalReadPath(readPath), true, readPath);
  for (const writePath of ["policies/workforce/TIMEKEEPING_ELIGIBILITY/versions", `policies/workforce/TIMEKEEPING_ELIGIBILITY/versions/${roleId}/publish`, "policies/workforce/AVAILABILITY_ELIGIBILITY/versions", "policies/delivery/future_reservation.v1/versions", "policies/delivery/future_reservation.v1/versions/" + roleId + "/publish"]) assert.equal(isAllowedPostPath(writePath), true, writePath);
  assert.equal(isOperationalReadPath("policies/workforce/UNKNOWN/stream"), false);
  assert.equal(isAllowedPostPath("policies/workforce/TIMEKEEPING_ELIGIBILITY/delete"), false);
});
test("BO System Policies is navigable and manages canonical Workforce policy rather than hidden defaults", () => {
  const navigation = fs.readFileSync(path.join(process.cwd(), "app/bo/navigation.ts"), "utf8");
  const view = fs.readFileSync(path.join(process.cwd(), "app/bo/system/policies/WorkforcePoliciesView.tsx"), "utf8");
  assert.match(navigation, /href: "\/bo\/system\/policies", label: "Policies"/);
  assert.match(view, /TIMEKEEPING_ELIGIBILITY/);
  assert.match(view, /CHECK_IN/);
  assert.match(view, /CHECK_OUT/);
  assert.match(view, /No effective policy/);
});
