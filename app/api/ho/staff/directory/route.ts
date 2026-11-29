// PAP-2358 · WFM-STAFF. Exact HO Staging read admission; authorization stays in BFF.
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleHoManualStaffDirectory, type HoManualStaffCreateEnv } from "@/lib/ho-manual-staff-create-facade";
import { observeStaffDirectoryCore } from "./directory-timing";

export const runtime = "nodejs";

export async function GET(request: Request): Promise<Response> {
  const { env } = await getCloudflareContext({ async: true }) as unknown as { env: HoManualStaffCreateEnv };
  const url = new URL(request.url);
  if (env.APP_ENV !== "staging" || !env.PINO_BO_CORE || url.pathname !== "/api/ho/staff/directory" || url.search) {
    return handleHoManualStaffDirectory(request, env);
  }

  const timing = observeStaffDirectoryCore(env.PINO_BO_CORE);
  const response = await handleHoManualStaffDirectory(request, { ...env, PINO_BO_CORE: timing.binding });
  if (response.status === 200) {
    console.info("PAP-2438 HO Staff directory timings", timing.durations);
  }
  return response;
}
