export interface BillingProfile {
  APP_ENV?: string;
  RELEASE_PROFILE?: string;
  CORE_PROFILE?: string;
  RELEASE_ADMISSION?: string;
  BILLING_READ_ADMISSION?: string;
}

export function billingHostAllowed(request: Request, env: BillingProfile): boolean {
  const u = new URL(request.url);
  if (u.protocol !== "https:" || u.username || u.password || u.hash ||
      (request.headers.get("host") ?? u.host) !== u.host) return false;
  if (env.APP_ENV === "staging") return u.host === "bo.staging.pinohouse.art" &&
    (!env.RELEASE_PROFILE || env.RELEASE_PROFILE === "team-staging") &&
    (!env.CORE_PROFILE || env.CORE_PROFILE === "pino-core-staging");
  return env.APP_ENV === "production" && request.method === "GET" &&
    env.RELEASE_PROFILE === "team-production" && env.CORE_PROFILE === "pino-core-production" &&
    env.RELEASE_ADMISSION === "enabled" && env.BILLING_READ_ADMISSION === "enabled" &&
    u.host === "bo.pinohouse.art";
}
