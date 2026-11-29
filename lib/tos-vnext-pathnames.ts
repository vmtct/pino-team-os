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
