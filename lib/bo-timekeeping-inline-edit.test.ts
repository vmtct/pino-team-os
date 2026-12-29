import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import {
  timekeepingRecordPatchFromCorrection,
  timekeepingRecordPatchFromMissedCheckout,
  validateTimekeepingReason,
} from "./bo-timekeeping-inline-edit";

test("PAP-3164 validates timekeeping correction/resolution reason length", () => {
  assert.deepEqual(validateTimekeepingReason("  ab  "), { ok: false, message: "Lý do cần ít nhất 3 ký tự." });
  assert.deepEqual(validateTimekeepingReason("a".repeat(501)), { ok: false, message: "Lý do không vượt quá 500 ký tự." });
  assert.deepEqual(validateTimekeepingReason("  Xác nhận qua camera  "), { ok: true, reason: "Xác nhận qua camera" });
});

test("PAP-3164 applies correction result while keeping recorded values immutable", () => {
  const base = {
    id: "01a2bc47-c2b1-7298-ad32-ee31a7b7732e",
    name: "Tri Minh Van",
    status: "CLOSED",
    checkIn: "2026-12-28T10:52:00.000Z",
    checkOut: "2026-12-28T10:54:00.000Z",
    effectiveIn: "2026-12-28T10:52:00.000Z",
    effectiveOut: "2026-12-28T10:54:00.000Z",
    duration: 120,
    latestCorrectionId: null,
  };
  const updated = timekeepingRecordPatchFromCorrection(base, {
    correction: {
      id: "01a2bc47-ffff-7000-8000-000000000001",
      timekeepingSessionId: base.id,
      correctionType: "CHECK_OUT_AT",
      reason: "Quên bấm ra đúng giờ",
      correctedCheckInAt: base.checkIn,
      correctedCheckOutAt: "2026-12-28T11:30:00.000Z",
      createdByUserId: "01a2bc47-aaaa-7000-8000-000000000001",
      supersedesCorrectionId: null,
      createdAt: "2026-12-29T04:00:00.000Z",
    },
    effective: {
      checkInAt: base.checkIn,
      checkOutAt: "2026-12-28T11:30:00.000Z",
      durationSeconds: 2280,
    },
  });
  assert.equal(updated.checkIn, base.checkIn);
  assert.equal(updated.checkOut, base.checkOut);
  assert.equal(updated.effectiveOut, "2026-12-28T11:30:00.000Z");
  assert.equal(updated.duration, 2280);
  assert.equal(updated.latestCorrectionId, "01a2bc47-ffff-7000-8000-000000000001");
  assert.equal(updated.latestCorrectionReason, "Quên bấm ra đúng giờ");
});

test("PAP-3164 applies missed checkout resolution and closes OPEN session", () => {
  const base = {
    id: "01a2bc47-77d0-702a-a503-a61b3303d0c8",
    name: "Staff QA",
    status: "OPEN",
    checkIn: "2026-12-28T10:00:00.000Z",
    checkOut: null,
    effectiveIn: "2026-12-28T10:00:00.000Z",
    effectiveOut: null,
    duration: null,
  };
  const updated = timekeepingRecordPatchFromMissedCheckout(base, {
    session: {
      id: base.id,
      staffMemberId: "01a2bc47-bbbb-7000-8000-000000000001",
      centerId: "01a2724a-8c36-7c8f-ad95-d9e3521fff6d",
      assignmentId: null,
      workDate: "2026-12-28",
      status: "CLOSED",
      checkInAt: base.checkIn,
      checkOutAt: "2026-12-28T12:00:00.000Z",
      createdAt: base.checkIn,
      updatedAt: "2026-12-29T04:00:00.000Z",
    },
    resolution: {
      reason: "Quản lý xác nhận ca tối",
      resolvedByUserId: "01a2bc47-aaaa-7000-8000-000000000001",
      resolvedAt: "2026-12-29T04:00:00.000Z",
    },
  });
  assert.equal(updated.status, "CLOSED");
  assert.equal(updated.checkOut, "2026-12-28T12:00:00.000Z");
  assert.equal(updated.effectiveOut, "2026-12-28T12:00:00.000Z");
  assert.equal(updated.duration, 7200);
});

test("PAP-3164 wires inline editor into Quick View, Full Detail, and canonical nav", () => {
  const quickView = readFileSync("app/bo/components/registration/BoQuickView.tsx", "utf8");
  const workspace = readFileSync("app/bo/components/registration/BoRegistrationWorkspace.tsx", "utf8");
  const nav = readFileSync("app/bo/navigation.ts", "utf8");
  const legacyPage = readFileSync("app/bo/workforce/timekeeping/page.tsx", "utf8");
  const adapter = readFileSync("public/bo-authority-source/school-adapters.js", "utf8");

  assert.match(quickView, /BoTimekeepingInlineEditor/);
  assert.match(workspace, /BoTimekeepingInlineEditor/);
  assert.match(nav, /href: "\/bo\?module=timekeeping", label: "Timekeeping"/);
  assert.match(legacyPage, /canonicalTimekeepingRedirect/);
  assert.match(adapter, /latestCorrectionId/);
});
