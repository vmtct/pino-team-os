import { workforceRead, type GlobalWeekResult } from "./workforce-read-client";
import { workforceWeekDisplayLabel } from "@/lib/workforce-week-display";
import { workforceAssignmentNote } from "./workforce-shift-note";
import type { BoModuleReadAdapter } from "@/app/bo/architecture/BoModuleFactory";
import type { BoWorkforcePlanningBootstrap } from "@/lib/bo-model";

type AuthorizedWeeks = {
  bootstrap: BoWorkforcePlanningBootstrap;
  weeksByCenter: Array<{ centerId: string; result: GlobalWeekResult }>;
};

async function authorizedWeeks(fetcher: typeof fetch = fetch, selectedCenterId?: string): Promise<AuthorizedWeeks> {
  const bootstrap = await workforceRead.bootstrap(fetcher);
  const scope = selectedCenterId ? bootstrap.centers.filter(center => center.id === selectedCenterId) : bootstrap.centers;
  // Refuse forged/revoked scope before global-weeks or any detail read.
  if (selectedCenterId && scope.length !== 1) throw Error("Cơ sở không được cấp quyền trong Workforce.");
  const weeksByCenter = await Promise.all(scope.map(async ({ id }) => ({
    centerId: id,
    result: await workforceRead.globalWeeks(id, fetcher),
  })));
  return { bootstrap, weeksByCenter };
}

function visibleWeeks(weeks: GlobalWeekResult["termWeeks"]): GlobalWeekResult["termWeeks"] {
  const ordered = [...weeks].sort((a, b) => a.startDate.localeCompare(b.startDate));
  const today = new Date().toISOString().slice(0, 10);
  const firstActive = ordered.findIndex((week) => week.endDate >= today);
  const first = Math.max(0, (firstActive < 0 ? ordered.length : firstActive) - 4);
  return ordered.slice(first, first + 12);
}

type WeeklySummary = Awaited<ReturnType<typeof workforceRead.summaries>>[number];

export async function authorizedWorkforceSnapshots(fetcher: typeof fetch = fetch, selectedCenterId?: string): Promise<{
  weeks: AuthorizedWeeks;
  snapshots: WeeklySummary[];
}> {
  const weeks = await authorizedWeeks(fetcher, selectedCenterId);
  // The Founder can see many Centers. Serial reads of every visible week
  // previously kept the shared BO list loading for 30+ seconds. Bound
  // concurrency while retaining the original Center/week order and scope.
  const requested = weeks.weeksByCenter.flatMap(({ centerId, result }) =>
    visibleWeeks(result.termWeeks).map((week) => ({ centerId, termWeekId: week.id })),
  );
  const snapshots = new Array<WeeklySummary>(requested.length);
  const scopedStaging = Boolean(selectedCenterId) && typeof window !== "undefined" &&
    window.location.origin === "https://bo.staging.pinohouse.art";
  const stride = scopedStaging ? 3 : 1;
  const limit = 4;
  let nextIndex = 0;
  let stopped = false;
  const workers = Array.from({ length: Math.min(limit, Math.ceil(requested.length / stride)) }, async () => {
    while (!stopped && nextIndex < requested.length) {
      const index = nextIndex;
      nextIndex += stride;
      const { centerId, termWeekId } = requested[index];
      try {
        if (!scopedStaging) {
          snapshots[index] = await workforceRead.weekly(centerId, termWeekId, fetcher);
          continue;
        }
        const ids = requested.slice(index,index + stride).map(item => item.termWeekId);
        const batch = await workforceRead.summaries(centerId, ids, fetcher);
        if (!Array.isArray(batch) || batch.length !== ids.length ||
            batch.some((week,i) => week?.centerId !== centerId || week.termWeekId !== ids[i] ||
              ![week.staff,week.templates,week.availability,week.assignments].every(Array.isArray)))
          throw Error("Invalid weekly scope");
        batch.forEach((week,i) => { snapshots[index+i] = week; });
      } catch (error) {
        // Never publish a partial schedule or start more reads after a denial.
        stopped = true;
        throw error;
      }
    }
  });
  await Promise.all(workers);
  return { weeks, snapshots };
}

export const termWeeksAdapter: BoModuleReadAdapter = {
  async list(fetcher: typeof fetch = fetch) {
    const { weeksByCenter } = await authorizedWeeks(fetcher);
    const byId = new Map<string, Record<string, unknown>>();
    for (const { result } of weeksByCenter) {
      for (const week of result.termWeeks) {
        const term = result.terms.find((entry) => entry.id === week.termId);
        byId.set(week.id, {
          id: week.id, name: week.code, term: term?.displayName ?? week.termId,
          startDate: week.startDate, endDate: week.endDate, ordinal: week.ordinal,
        });
      }
    }
    return [...byId.values()].sort((a, b) => String(a.startDate).localeCompare(String(b.startDate)));
  },
};

function displayLookups(weeks: AuthorizedWeeks) {
  const centers = new Map(weeks.bootstrap.centers.map(center => [center.id, center.displayName]));
  const labels = new Map<string, string>();
  const codes = new Map<string, string>();
  for (const {centerId, result} of weeks.weeksByCenter) {
    for (const week of result.termWeeks) {
      labels.set(centerId + ":" + week.id, week.code + " · " + week.startDate + " → " + week.endDate);
      codes.set(centerId + ":" + week.id, week.code);
    }
  }
  return {
    centerName: (centerId: string) => centers.get(centerId) ?? centerId,
    weekName: (centerId: string, weekId: string) => labels.get(centerId + ":" + weekId) ?? weekId,
    weekCode: (centerId: string, weekId: string) => codes.get(centerId + ":" + weekId) ?? weekId,
  };
}
export const shiftPlansAdapter = {
  async list(fetcher: typeof fetch = fetch, selectedCenterId?: string) {
    const { snapshots, weeks } = await authorizedWorkforceSnapshots(fetcher, selectedCenterId);
    const display = displayLookups(weeks);
    return snapshots.filter((s) => s.windows?.availability.shiftPlanExists === true).map((s) => ({
      id: s.centerId + ":" + s.termWeekId, name: workforceWeekDisplayLabel(display.weekName(s.centerId, s.termWeekId)),
      centerName: display.centerName(s.centerId), termWeekLabel: display.weekCode(s.centerId, s.termWeekId),
      centerId: s.centerId, termWeekId: s.termWeekId,
      availabilityState: s.windows?.availability.state ?? "UNKNOWN",
      planningState: s.windows?.planning.state ?? "UNKNOWN",
      registrationOpen: s.windows?.availability.availabilityRegistrationOpen ?? false,
    }));
  },
} satisfies BoModuleReadAdapter;

export const availabilityAdapter = {
  async list(fetcher: typeof fetch = fetch, selectedCenterId?: string) {
    const { snapshots, weeks } = await authorizedWorkforceSnapshots(fetcher, selectedCenterId);
    const display = displayLookups(weeks);
    return snapshots.flatMap((s) => s.availability.map((a) => ({
      id: a.id, name: s.staff.find((staff) => staff.id === a.staffMemberId)?.displayLabel ?? a.staffMemberId,
      centerName: display.centerName(a.centerId), termWeekLabel: display.weekName(a.centerId,s.termWeekId),
      centerId: a.centerId, termWeekId: a.termWeekId, status: a.status, shiftCount: a.items.length,
    })));
  },
} satisfies BoModuleReadAdapter;

function localClockTime(value: string | null | undefined): string {
  if (!value) return "";
  const m = /(?:T|\s)(\d{2}:\d{2})/.exec(value) ?? /^(\d{2}:\d{2})$/.exec(value);
  return m ? m[1] : "";
}

const COVERAGE_MODE_LABELS: Record<string, string> = {
  FULL_SHIFT: "Trọn ca",
  CUSTOM_RANGE: "Khung giờ riêng",
  CLASSROOM_TIME: "Theo giờ lớp",
};

export const assignmentsAdapter = {
  async list(fetcher: typeof fetch = fetch, selectedCenterId?: string) {
    const { snapshots, weeks } = await authorizedWorkforceSnapshots(fetcher, selectedCenterId);
    const display = displayLookups(weeks);
    return snapshots.flatMap((s) => s.assignments.map((a) => {
      const template = s.templates.find((t) => t.id === a.shiftTemplateId);
      const firstWindow = a.effectiveWork?.windows?.[0];
      const lastWindow = a.effectiveWork?.windows?.[a.effectiveWork.windows.length - 1];
      const startTime =
        localClockTime(a.effectiveStartLocal) ||
        localClockTime(firstWindow?.startsLocal) ||
        localClockTime(template?.startLocalTime);
      const endTime =
        localClockTime(a.effectiveEndLocal) ||
        localClockTime(lastWindow?.endsLocal) ||
        localClockTime(template?.endLocalTime);
      return {
        id: a.id, name: s.staff.find((staff) => staff.id === a.staffMemberId)?.displayLabel ?? a.staffMemberId,
        centerName: display.centerName(a.centerId), termWeekLabel: display.weekName(a.centerId,s.termWeekId),
        centerId: a.centerId, termWeekId: s.termWeekId, workDate: a.workDate,
        shift: template?.displayLabel ?? a.shiftTemplateId,
        startTime,
        endTime,
        coverageMode: COVERAGE_MODE_LABELS[a.coverageMode] ?? a.coverageMode ?? "",
        status: a.status,
        note: workforceAssignmentNote(a),
      };
    }));
  },
} satisfies BoModuleReadAdapter;
