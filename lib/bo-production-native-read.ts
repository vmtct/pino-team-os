/** PAP-1598 / PAP-1017. Presentation admission only, never an ACL grant.
 * Preserve Staging review, existing Core transport and all other live routes.
 * Default OFF until a separately approved exact Production release. */
export type BoProductionNativeReadEnv = {
  APP_ENV?: string;
  BO_UI_ONLY?: string;
  BO_PRODUCTION_NATIVE_READS?: string;
};
const routes = {
  "workforce-availability": "/bo/workforce-availability",
  "workforce-assignments": "/bo/workforce-assignments",
} as const;
export type BoProductionNativeReadModule = keyof typeof routes;
export function isBoProductionNativeReadModule(key: string): key is BoProductionNativeReadModule {
  return Object.hasOwn(routes, key);
}
export function boProductionNativeReadPath(path: string, key?: string): boolean {
  return key === undefined
    ? Object.values(routes).some(route => route === path)
    : isBoProductionNativeReadModule(key) && routes[key] === path;
}
export function boProductionNativeReadsEnabled(env: BoProductionNativeReadEnv, host: string): boolean {
  return host === "bo.pinohouse.art" && env.APP_ENV === "production" &&
    (env.BO_UI_ONLY === undefined || env.BO_UI_ONLY === "disabled") &&
    env.BO_PRODUCTION_NATIVE_READS === "workforce-read-v1";
}
/** Missing-session response only, before OpenNext/React can stream an HTML redirect.
 * Never authenticates a cookie, admits a route or changes the canonical Core gate.
 * Scope is the exact, explicitly enabled production read pilot. */
export function boProductionNativeReadEntryDenial(
  request: Request, env: BoProductionNativeReadEnv,
): Response | undefined {
  const url = new URL(request.url);
  if (url.origin !== "https://bo.pinohouse.art" ||
      !boProductionNativeReadsEnabled(env, url.host) ||
      !boProductionNativeReadPath(url.pathname) ||
      !["GET", "HEAD"].includes(request.method)) return undefined;
  const headerHost = request.headers.get("host");
  if (headerHost !== null && headerHost !== url.host) {
    return new Response(null, { status: 404, headers: { "cache-control": "no-store" } });
  }
  // Match the existing BO credential parser: the first matching cookie must be nonempty.
  // A present session (valid or invalid) still goes through the original auth path.
  const session = request.headers.get("cookie")?.split(";").map(value => value.trim())
    .find(value => value.startsWith("pino_staff_password_session="))?.slice("pino_staff_password_session=".length) ?? "";
  if (session) return undefined;
  return new Response(null, { status: 307, headers: {
    location: "https://bo.pinohouse.art/staff-login", "cache-control": "no-store",
  } });
}

export function assertBoProductionNativeReadScope(
  moduleKey: string, requestedKey: string, selectedCenter: string,
  authorizedCenterIds: readonly string[], requestedCenter: string | undefined,
): void {
  if (!isBoProductionNativeReadModule(moduleKey) || requestedKey !== moduleKey ||
    !selectedCenter || !authorizedCenterIds.includes(selectedCenter) ||
    requestedCenter !== selectedCenter) throw Error("BO_NATIVE_READ_SCOPE_DENIED");
}
