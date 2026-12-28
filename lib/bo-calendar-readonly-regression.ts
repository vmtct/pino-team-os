/**
 * PAP-3155 (under PAP-3154 / PAP-3150): fail-closed, READ-ONLY Staging
 * regression guard for /bo/calendar. Never targets production, never mutates
 * calendar exclusions, and never accepts unverified serving SHAs.
 */
const SHA_40 = /^[0-9a-f]{40}$/;
const JSON_STATE_PATH = /\.json$/i;
const MUTATING_METHODS = new Set(["POST", "PUT", "PATCH", "DELETE"]);

export const BO_CALENDAR_RO_ORIGIN = "https://bo.staging.pinohouse.art";
export const BO_CALENDAR_RO_PATH = "/bo/calendar";
export const BO_CALENDAR_EXCLUSIONS_API_PREFIX = "/api/bo/delivery/calendar-exclusions";

export type BoCalendarReadonlyEnv = {
  BO_CALENDAR_RO_RUN?: string;
  BO_CALENDAR_RO_EXPECTED_SHA?: string;
  BO_CALENDAR_RO_SERVING_SHA?: string;
  BO_CALENDAR_RO_STORAGE_STATE?: string;
  BO_CALENDAR_RO_EXPECTED_CENTER?: string;
};

export function boCalendarReadonlyUrl(): string {
  return new URL(BO_CALENDAR_RO_PATH, BO_CALENDAR_RO_ORIGIN).toString();
}

export function validateBoCalendarReadonlyEnv(env: BoCalendarReadonlyEnv): string[] {
  const errors: string[] = [];
  if (env.BO_CALENDAR_RO_RUN !== "1") {
    errors.push("explicit BO_CALENDAR_RO_RUN=1 required");
  }
  if (!SHA_40.test(env.BO_CALENDAR_RO_EXPECTED_SHA ?? "")) {
    errors.push("full immutable 40-character expected SHA required");
  }
  if (!SHA_40.test(env.BO_CALENDAR_RO_SERVING_SHA ?? "")) {
    errors.push("independently verified 40-character Staging serving SHA required");
  }
  if (
    env.BO_CALENDAR_RO_EXPECTED_SHA &&
    env.BO_CALENDAR_RO_SERVING_SHA &&
    env.BO_CALENDAR_RO_EXPECTED_SHA !== env.BO_CALENDAR_RO_SERVING_SHA
  ) {
    errors.push("stale Worker: serving SHA does not equal expected SHA");
  }
  const statePath = env.BO_CALENDAR_RO_STORAGE_STATE ?? "";
  if (!statePath || !JSON_STATE_PATH.test(statePath) || statePath.includes("://") || statePath.includes("\n")) {
    errors.push("BO_CALENDAR_RO_STORAGE_STATE must be an existing private local .json storageState path");
  }
  const expectedCenter = (env.BO_CALENDAR_RO_EXPECTED_CENTER ?? "").trim();
  if (!expectedCenter) {
    errors.push("BO_CALENDAR_RO_EXPECTED_CENTER required to verify QA Center context");
  }
  return errors;
}

export function isBoCalendarMutationRequest(method: string, urlString: string): boolean {
  if (!MUTATING_METHODS.has(method.toUpperCase())) return false;
  try {
    const parsed = new URL(urlString);
    return (
      parsed.origin === BO_CALENDAR_RO_ORIGIN &&
      (parsed.pathname === BO_CALENDAR_EXCLUSIONS_API_PREFIX ||
        parsed.pathname.startsWith(`${BO_CALENDAR_EXCLUSIONS_API_PREFIX}/`))
    );
  } catch {
    return false;
  }
}
