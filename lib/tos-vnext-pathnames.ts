/** PAP-2450: static pathname syntax only; never an admission or ACL grant. */
import type { TosVNextAppId } from "../app/components/tos-vnext/identity";

export const TOS_VNEXT_HOME_PATH = "/tos" as const;
export const TOS_VNEXT_DEFAULT_PATH = {
  shift: "/tos/shift/today",
  reception: "/tos/reception/overview",
  station: "/tos/station/overview",
  "shift-lead": "/tos/shift-lead",
  classroom: "/tos/classroom",
  training: "/tos/training/progress",
} as const satisfies Record<TosVNextAppId, string>;

const STATIC_ROUTES = [
  { path: TOS_VNEXT_HOME_PATH, app: "home", tab: null },
  { path: "/tos/shift/today", app: "shift", tab: "today" },
  { path: "/tos/shift/schedule", app: "shift", tab: "calendar" },
  { path: "/tos/shift/history", app: "shift", tab: "hours" },
  { path: "/tos/shift/income", app: "shift", tab: "pay" },
  { path: "/tos/reception/overview", app: "reception", tab: "overview" },
  { path: "/tos/reception/arrivals", app: "reception", tab: "arrivals" },
  { path: "/tos/reception/pinoria", app: "reception", tab: "pinoria" },
  { path: "/tos/station/overview", app: "station", tab: "overview" },
  { path: "/tos/station/pinoria", app: "station", tab: "pinoria" },
  { path: "/tos/station/students", app: "station", tab: "students" },
  { path: "/tos/station/devices", app: "station", tab: "devices" },
  { path: "/tos/station/tv", app: "station", tab: "tv" },
  { path: "/tos/shift-lead", app: "shift-lead", tab: null },
  { path: "/tos/classroom", app: "classroom", tab: null },
  { path: "/tos/training/progress", app: "training", tab: "progress" },
  { path: "/tos/training/certificates", app: "training", tab: "certificates" },
  { path: "/tos/training/academy", app: "training", tab: "progress" },
  { path: "/tos/training/academy/fnd-01", app: "training", tab: "progress" },
  { path: "/tos/training/academy/fnd-03", app: "training", tab: "progress" },
  { path: "/tos/training/academy/fnd-04", app: "training", tab: "progress" },
] as const satisfies readonly {path: string; app: "home" | TosVNextAppId; tab: string | null}[];

export type TosVNextStaticRoute = typeof STATIC_ROUTES[number];
export type TosVNextStaticPath = TosVNextStaticRoute["path"];
const staticByPath = new Map<string, TosVNextStaticRoute>(STATIC_ROUTES.map(route => [route.path, route]));
const appRootAliases = new Map<string, string>(Object.entries(TOS_VNEXT_DEFAULT_PATH).map(([app, path]) => ["/tos/" + app, path]));

export function resolveTosVNextStaticPath(pathname: string): TosVNextStaticRoute | null {
  // Do not normalize a URL, encoded path, unknown suffix, or synthetic identifier.
  const route = staticByPath.get(appRootAliases.get(pathname) ?? pathname);
  return route ? {...route} : null;
}

export function tosVNextTabPath<A extends Exclude<TosVNextStaticRoute["app"], "home">>(
  app: A, tab: Extract<TosVNextStaticRoute, {app: A}>["tab"],
): TosVNextStaticPath | null {
  return STATIC_ROUTES.find(route => route.app === app && route.tab === tab)?.path ?? null;
}

/** Planned occurrence opening route. Syntax only; not included in host admission until mounted. */
export type TosClassroomOpeningPath = `/tos/classroom/${string}/${string}/opening`;
export type TosClassroomOpeningRoute = {path:TosClassroomOpeningPath;app:"classroom";view:"opening";runningClassId:string;localDate:string;teachingContextKey:string};
const classroomOpeningPattern=/^\/tos\/classroom\/([0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12})\/(\d{4}-\d{2}-\d{2})\/opening$/;
export function resolveTosClassroomOpeningPath(pathname:string):TosClassroomOpeningRoute|null{
 const match=classroomOpeningPattern.exec(pathname);
 if(!match||match[0]!==pathname)return null;
 const [,runningClassId,localDate]=match;
 const parsed=new Date(localDate+"T00:00:00.000Z");
 if(!Number.isFinite(parsed.valueOf())||parsed.toISOString().slice(0,10)!==localDate)return null;
 return {path:pathname as TosClassroomOpeningPath,app:"classroom",view:"opening",runningClassId,localDate,teachingContextKey:runningClassId+":"+localDate};
}
export function tosClassroomOpeningPath(runningClassId:string,localDate:string):TosClassroomOpeningPath|null{
 return resolveTosClassroomOpeningPath("/tos/classroom/"+runningClassId+"/"+localDate+"/opening")?.path??null;
}
/** Only use a fresh, authenticated Classroom read model for the selected Center/day.
 * Never rehydrate a session, bypass confirmation, or infer a writable state from the pathname.
 */
export function selectTosClassroomOpeningView(route:TosClassroomOpeningRoute,centerId:string,localDate:string,model:Pick<import("./tos-classroom-v4-view-model").ClassroomV4ViewModel,"centerId"|"today"|"classes">):{openingClassId:string}|null{
 const canonical=resolveTosClassroomOpeningPath(route.path);
 if(!canonical||canonical.runningClassId!==route.runningClassId||canonical.localDate!==route.localDate||canonical.teachingContextKey!==route.teachingContextKey||route.app!=="classroom"||route.view!=="opening")return null;
 if(!centerId||model.centerId!==centerId||model.today!==localDate||route.localDate!==localDate)return null;
 const matches=model.classes.filter(row=>row.id===canonical.teachingContextKey);
 if(matches.length!==1||matches[0].runningClassId!==canonical.runningClassId)return null;
 return {openingClassId:canonical.teachingContextKey};
}
