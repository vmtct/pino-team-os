import { BoApiError } from "./bo-api";

export type DeliveryTopology = "FIXED_COHORT" | "OVERLAPPING_COHORT" | "FLEXIBLE_STUDIO";
export type DeliveryStatus = "ACTIVE" | "INACTIVE" | "ARCHIVED";

export interface F3Center { id: string; centerKey: string; displayName: string; timeZone: string; status: string }
export interface F3Path { id: string; code: string; displayName: string; status: string; version: number }
export interface F3LearningSpace { id: string; centerId: string; code: string; displayName: string; optimalConcurrentCapacity: number; hardConcurrentCapacity: number | null; status: DeliveryStatus; version: number }
export interface F3RunningClass { id: string; centerId: string; pathProgramId: string; learningSpaceId: string; operationalName: string; weekdayIso: number; windowStartsLocal: string; windowEndsLocal: string; deliveryTopology: DeliveryTopology; defaultParticipationMinutes: number | null; optimalConcurrentCapacity: number; hardConcurrentCapacity: number | null; status: DeliveryStatus; version: number }
export type F3RunningClassUpdate = Omit<F3RunningClass, "id" | "version"> & { expectedVersion: number };
export interface F3RunningClassBlock { id: string; runningClassId: string; blockKind: "LEARNING" | "BRIDGE" | "TRANSITION"; startsOffsetMinutes: number; endsOffsetMinutes: number; sharedBlockKey: string | null; label: string | null }
export interface F3Term { id: string; centerId: string; code: string; displayName: string; startDate: string; endDate: string; updatedAt: string; weekCount: number }
export interface F3TermWeek { id: string; termId: string; code: string; ordinal: number; startDate: string; endDate: string; rhythmKey: string; updatedAt: string }
export interface F3Session { id: string; centerId: string; pathProgramId: string; learningSpaceId: string | null; runningClassId: string | null; primarySyllabusId: string | null; learningSyllabusVersionId: string | null; localDate: string; startsLocal: string; endsLocal: string; startsAt: string; endsAt: string; timeZone: string; optimalConcurrentCapacity: number | null; hardConcurrentCapacity: number | null; status: string }
export interface F3PolicyStream { streamId: string; targetType: "CENTER" | "GLOBAL"; targetId: string | null; revision: number; draftVersionId: string | null; draftVersion: number | null; draftValue: { horizonDays: number } | null; publishedVersionId: string | null; publishedVersion: number | null; effectiveFrom: string | null; effectiveUntil: string | null; publishedValue: { horizonDays: number } | null }

export interface F3BootstrapState {
  asOf: string;
  centers: F3Center[];
  paths: F3Path[];
  learningSpaces: F3LearningSpace[];
  activeLearningSpaces: F3LearningSpace[];
  runningClasses: F3RunningClass[];
  activeRunningClasses: F3RunningClass[];
  runningClassBlocks: F3RunningClassBlock[];
  terms: F3Term[];
  termWeeks: F3TermWeek[];
  upcomingSessions: F3Session[];
  materializationPolicyStreams: F3PolicyStream[];
}

export const f3DeliveryApi = {
  async forCenter(centerId: string) {
    if (!/^[a-f0-9]{8}-(?:[a-f0-9]{4}-){3}[a-f0-9]{12}$/i.test(centerId)) throw Error("Invalid Center");
    const state = await readOne<F3BootstrapState>("delivery/bootstrap-state?centerId=" + encodeURIComponent(centerId));
    if (state.centers.length !== 1 || state.centers[0]?.id !== centerId ||
        [state.learningSpaces, state.activeLearningSpaces, state.runningClasses, state.activeRunningClasses,
         state.terms, state.upcomingSessions].some(rows => rows.some(row => row.centerId !== centerId)))
      throw Error("Unexpected Center scope");
    return state;
  },
  bootstrap: () => readOne<F3BootstrapState>("delivery/bootstrap-state"),
  createTerm: (body: unknown) => writeOne<F3Term>("delivery/terms", body, crypto.randomUUID()),
  neutralizeTerm: (id: string, body: unknown) => writeOne<{ termId: string; centerId: string; deleted: true }>(`delivery/terms/${encodeURIComponent(id)}/neutralize`, body, crypto.randomUUID()),
  createTermWeek: (body: unknown) => writeOne<F3TermWeek>("delivery/term-weeks", body, crypto.randomUUID()),
  updateTermWeek: (id: string, body: unknown) => writeOne<F3TermWeek>(`delivery/term-weeks/${encodeURIComponent(id)}/update`, body, crypto.randomUUID()),
  deleteTermWeek: (id: string, body: unknown) => writeOne<{ termWeekId: string; centerId: string; deleted: true }>(`delivery/term-weeks/${encodeURIComponent(id)}/delete`, body, crypto.randomUUID()),
  createLearningSpace: (body: unknown) => writeOne<F3LearningSpace>("delivery/learning-spaces", body),
  transitionLearningSpace: (id: string, body: unknown) => writeOne<F3LearningSpace>(`delivery/learning-spaces/${encodeURIComponent(id)}/lifecycle`, body),
  createRunningClass: (body: unknown) => writeOne<F3RunningClass>("delivery/running-classes", body),
  updateRunningClass: (id: string, body: F3RunningClassUpdate) => patchOne<F3RunningClass>(`delivery/running-classes/${encodeURIComponent(id)}`, body),
  transitionRunningClass: (id: string, body: unknown) => writeOne<F3RunningClass>(`delivery/running-classes/${encodeURIComponent(id)}/lifecycle`, body),
  createRunningClassBlock: (body: unknown) => writeOne<F3RunningClassBlock>("delivery/running-class-blocks", body),
  createMaterializationPolicyDraft: (body: unknown) => writeOne<{ streamId: string; versionId: string; version: number; revision: number }>("policies/delivery/materialization.v1/versions", body),
  publishMaterializationPolicy: (versionId: string, body: unknown) => writeOne<{ published: boolean }>(`policies/delivery/materialization.v1/versions/${encodeURIComponent(versionId)}/publish`, body),
  materialize: (body: unknown) => writeOne<{ policy: { horizonDays: number }; attempted: number; materialized: number; existing: number; excluded: number; noOccurrence: number }>("delivery/materializations", body),
};

async function readOne<T>(path: string): Promise<T> {
  const response = await fetch(`/api/bo/${path}`, { cache: "no-store" });
  return parse<T>(response, "Back Office delivery state could not be loaded.");
}

async function writeOne<T>(path: string, body: unknown, idempotencyKey?: string): Promise<T> {
  const response = await fetch(`/api/bo/${path}`, {
    method: "POST",
    headers: { "content-type": "application/json", ...(idempotencyKey ? { "idempotency-key": idempotencyKey } : {}) },
    body: JSON.stringify(body),
  });
  return parse<T>(response, "Back Office delivery command could not be completed.");
}

async function patchOne<T>(path: string, body: unknown): Promise<T> {
  const response = await fetch(`/api/bo/${path}`, { method: "PATCH", headers: { "content-type": "application/json" }, body: JSON.stringify(body) });
  return parse<T>(response, "Back Office delivery update could not be completed.");
}

async function parse<T>(response: Response, fallback: string): Promise<T> {
  const payload = await response.json() as { data?: T; error?: { message?: string; requestId?: string } };
  if (!response.ok || payload.data === undefined) {
    throw new BoApiError(response.status, payload.error?.message ?? fallback, response.headers.get("x-request-id") ?? payload.error?.requestId ?? null);
  }
  return payload.data;
}
