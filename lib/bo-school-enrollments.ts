import { handleBoOperationalReadRequest, type BoReadEnv } from "./bo-read-handler";
import { boSkeletonEnabled } from "./bo-skeleton";
import type { BoSubscriptionDirectoryPage, BoLearnerLifecycle, BoLearnerEnrollment } from "./bo-model";

// Additive rollout: older Core receipts do not carry these projection fields.
const localTime = (value: unknown) => typeof value === 'string' && /^(?:[01][0-9]|2[0-3]):[0-5][0-9]$/.test(value) ? value : null;
const timestamp = (value: unknown) => typeof value === 'string' && Number.isFinite(Date.parse(value)) ? value : null;

type EnrollmentProjection = BoLearnerEnrollment & {weekdayIso?:number;scheduleStartsLocal?:string|null;scheduleEndsLocal?:string|null;createdAt?:string;updatedAt?:string};
type EnrollmentLifecycle = Omit<BoLearnerLifecycle,"subscriptions"> & {subscriptions:Array<Omit<BoLearnerLifecycle["subscriptions"][number],"enrollments">&{enrollments:EnrollmentProjection[]}>};

type Env = BoReadEnv & { APP_ENV?: string; BO_UI_ONLY?: string };
const uuid = (value: unknown): value is string => typeof value === "string" && /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(value);
const json = (body: unknown, status = 200) => Response.json(body, { status, headers: { "cache-control": "private, no-store" } });
class Denied { constructor(readonly response: Response) {} }

// An application projection over existing canonical, independently authorized
// reads. Never fetch a global audit/store, and never return guardians/private
// lifecycle fields to the table. The subscription page defines the visible IDs.
export async function handleBoSchoolEnrollments(request: Request, env: Env): Promise<Response> {
  const url = new URL(request.url);
  if (!boSkeletonEnabled(env, url.hostname)) return json({ error: { code: "NOT_FOUND" } }, 404);
  if (request.method !== "GET") return json({ error: { code: "METHOD_NOT_ALLOWED" } }, 405);
  const allowed = ["centerId", "limit", "beforeCreatedAt", "beforeSubscriptionId"];
  if ([...url.searchParams.keys()].some(key => !allowed.includes(key) || url.searchParams.getAll(key).length !== 1)) return json({ error: { code: "INVALID_QUERY" } }, 400);
  // PAP-1335: explicit Center is mandatory; a missing or forged scope may never fall back to all Centers.
  const requestedCenters = url.searchParams.getAll("centerId");
  if (requestedCenters.length !== 1 || !uuid(requestedCenters[0])) return json({ error: { code: "INVALID_CENTER" } }, 400);
  const centerId = requestedCenters[0]!;
  const limit = url.searchParams.get("limit") || "100";
  if (!/^\d+$/.test(limit) || Number(limit) < 1 || Number(limit) > 100) return json({ error: { code: "INVALID_QUERY" } }, 400);
  url.searchParams.set("limit", limit);
  const read = async <T>(path: string, query = ""): Promise<T> => {
    const target = new URL("/api/bo/" + path + query, url.origin);
    const result = await handleBoOperationalReadRequest(new Request(target, { headers: request.headers }), env, path, undefined, path === "subscriptions/center-directory");
    if (result.status !== 200) throw new Denied(result);
    return (await result.json() as { data: T }).data;
  };
  try {
    // PAP-2181: use the immutable owning-Center directory, exactly as BO Subscription Detail does. Legacy affiliation/placement alone never establishes Subscription ownership.
    const page = await read<Omit<BoSubscriptionDirectoryPage,"items"> & {schedule?:Array<{studentId:string;subscriptionId:string;enrollments:EnrollmentProjection[]}>;items:Array<BoSubscriptionDirectoryPage["items"][number]&{centerId:string}>}>("subscriptions/center-directory", "?" + url.searchParams);
    if (!page || !Array.isArray(page.items) || page.items.length > Number(limit) || !Object.hasOwn(page, "nextCursor")) throw Error("Invalid subscription page");
    const visible = new Map(page.items.map(s => {
      if (s.centerId !== centerId || !uuid(s.id) || !uuid(s.studentProfileId) || typeof s.studentDisplayName !== "string" || typeof s.pathDisplayName !== "string") throw Error("Invalid subscription identity");
      return [s.id, s] as const;
    }));
    if (visible.size !== page.items.length) throw Error("Duplicate subscription identity");
    const lifecycles = new Map<string, {subscriptions:Array<{subscription:{id:string};enrollments:EnrollmentProjection[]}>}>();
    if (page.schedule !== undefined) {
      if (!Array.isArray(page.schedule) || page.schedule.length !== visible.size) throw Error("Incomplete schedule");
      const matched = new Set<string>();
      for (const {studentId, subscriptionId, enrollments} of page.schedule) {
        if (!visible.has(subscriptionId) || visible.get(subscriptionId)?.studentProfileId !== studentId || matched.has(subscriptionId)) throw Error("Invalid schedule identity");
        matched.add(subscriptionId);
        const group = lifecycles.get(studentId) ?? {subscriptions:[]};
        group.subscriptions.push({subscription:{id:subscriptionId}, enrollments});
        lifecycles.set(studentId, group);
      }
    } else {
      // Older Core may omit the projection. Never retry a rejection or malformed receipt.
      const students = [...new Set(page.items.map(s => s.studentProfileId))];
      let index = 0;
      await Promise.all(Array.from({ length: Math.min(8, students.length) }, async () => {
        while (index < students.length) {
          const studentId = students[index++];
          // Each read additionally enforces canonical student ACL/center scope.
          const value = await read<EnrollmentLifecycle>(`students/${studentId}/lifecycle`, "?centerId=" + encodeURIComponent(centerId));
          if (value?.student?.id !== studentId || !Array.isArray(value.subscriptions)) throw Error("Invalid lifecycle identity");
          lifecycles.set(studentId, value);
        }
      }));
    }
    const items = [], seen = new Set<string>();
    for (const [studentId, lifecycle] of lifecycles) for (const group of lifecycle.subscriptions) {
      const subscription = visible.get(group.subscription.id);
      if (!subscription || subscription.studentProfileId !== studentId) continue;
      if (!Array.isArray(group.enrollments)) throw Error("Invalid enrollment list");
      for (const enrollment of group.enrollments) {
        if (!uuid(enrollment.id) || !uuid(enrollment.runningClassId) || enrollment.subscriptionId !== subscription.id || typeof enrollment.runningClassName !== "string" || seen.has(enrollment.id)) throw Error("Invalid enrollment binding");
        seen.add(enrollment.id);
        items.push({ id: enrollment.id, subscriptionId: subscription.id, studentProfileId: studentId, studentDisplayName: subscription.studentDisplayName, pathDisplayName: subscription.pathDisplayName,
          runningClassId: enrollment.runningClassId, runningClassName: enrollment.runningClassName, effectiveFromLocalDate: enrollment.effectiveFromLocalDate,
          effectiveUntilExclusiveLocalDate: enrollment.effectiveUntilExclusiveLocalDate, plannedEntryLocalTime: enrollment.plannedEntryLocalTime, plannedDurationMinutes: enrollment.plannedDurationMinutes,
          subscriptionDisplayName: [subscription.pathDisplayName, subscription.termWeeks ? `${subscription.termWeeks} tuần` : null, subscription.weeklyCommitment ? `${subscription.weeklyCommitment} buổi/tuần` : null, subscription.commercialReference || null].filter(Boolean).join(" · "),
          weekdayIso: Number.isInteger(enrollment.weekdayIso) && enrollment.weekdayIso! >= 1 && enrollment.weekdayIso! <= 7 ? enrollment.weekdayIso : null,
          scheduleStartsLocal: localTime(enrollment.scheduleStartsLocal), scheduleEndsLocal: localTime(enrollment.scheduleEndsLocal),
          createdAt: timestamp(enrollment.createdAt), updatedAt: timestamp(enrollment.updatedAt) });
      }
    }
    return json({ data: { items, limit: page.limit, nextCursor: page.nextCursor } });
  } catch (error) {
    if (error instanceof Denied) return error.response;
    return json({ error: { code: "SCHOOL_DIRECTORY_UNAVAILABLE", message: "Cannot verify enrollment directory" } }, 503);
  }
}
