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
export function assertBoProductionNativeReadScope(
  moduleKey: string, requestedKey: string, selectedCenter: string,
  authorizedCenterIds: readonly string[], requestedCenter: string | undefined,
): void {
  if (!isBoProductionNativeReadModule(moduleKey) || requestedKey !== moduleKey ||
    !selectedCenter || !authorizedCenterIds.includes(selectedCenter) ||
    requestedCenter !== selectedCenter) throw Error("BO_NATIVE_READ_SCOPE_DENIED");
}
