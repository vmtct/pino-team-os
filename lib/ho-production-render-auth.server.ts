import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { cache } from "react";
import { authorizeHoProductionShell, type HoEnv } from "./ho-auth";
import { BoShellGateError } from "./bo-shell-gate";
import { safeHoProductionReturnTo } from "./ho-production-admission";

/** Separate request-local cached check for the first rollout only. The middleware
 * replaces the navigation marker; it is not an identity or a grant. The Worker
 * must also enforce the exact route before any application or asset dispatch. */
export const authorizeHoProductionCentersForRender = cache(async () => {
  const requestHeaders = new Headers(await headers());
  if (!safeHoProductionReturnTo(requestHeaders.get("x-pino-ho-return-to"))) throw new BoShellGateError(404,"Not found");
  const { env } = await getCloudflareContext({ async: true }) as unknown as { env: HoEnv };
  return authorizeHoProductionShell(requestHeaders,env);
});
