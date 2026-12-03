export const HO_PRODUCTION_HOSTNAME = "ho.pinohouse.art";

export interface HoProductionAdmissionEnv {
  APP_ENV?: string;
  HO_PRODUCTION_ADMISSION?: string;
  HO_PRODUCTION_FOUNDER_USER_IDS?: string;
}

export function isHoProductionHost(host: string): boolean {
  return host.toLowerCase() === HO_PRODUCTION_HOSTNAME;
}

/** Recognize malformed aliases only to deny them; never treat them as admission. */
export function targetsHoProductionHost(host: string): boolean {
  return host.trim().toLowerCase().replace(/:\d+$/, "").replace(/\.$/, "") === HO_PRODUCTION_HOSTNAME;
}

export function hoProductionFounderCohort(
  host: string,
  env: HoProductionAdmissionEnv,
): string[] | null {
  if (!isHoProductionHost(host) || env.APP_ENV !== "production" || env.HO_PRODUCTION_ADMISSION !== "enabled") {
    return null;
  }

  const ids = (env.HO_PRODUCTION_FOUNDER_USER_IDS ?? "").split(",").map(id => id.trim()).filter(Boolean);
  return ids.length > 0 ? ids : null;
}

// First rollout contract for the separately reviewed ingress. Business-data writes
// stay out of this allowlist. Session endpoints use the existing Staff flow.
const readPages = new Set(["/", "/ho", "/ho/centers", "/staff-login", "/staff-password/change"]);
const readApis = new Set(["/api/staff-auth/status", "/api/bo/context", "/api/bo/centers"]);
const sessionCommands = new Set(["/api/staff-auth/login", "/api/staff-auth/logout", "/api/staff-auth/change-password"]);

export function hoProductionRouteAllowed(pathname: string, method: string): boolean {
  if (method === "GET") return readPages.has(pathname) || readApis.has(pathname);
  if (method === "HEAD") return readPages.has(pathname);
  return method === "POST" && sessionCommands.has(pathname);
}
