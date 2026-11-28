import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { cache } from "react";
import { authorizeHoShell, type HoEnv } from "./ho-auth";

/** Share the canonical check only within one React Server Component render.
 * Keep route handlers and explicit preview checks on fresh direct authorization.
 */
export const authorizeHoShellForRender = cache(async () => {
  const requestHeaders = new Headers(await headers());
  const { env } = await getCloudflareContext({ async: true }) as unknown as { env: HoEnv };
  return authorizeHoShell(requestHeaders, env);
});
