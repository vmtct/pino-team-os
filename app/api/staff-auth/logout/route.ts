import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleStaffLogout } from "@/lib/staff-logout-handler";
import { hoProductionSessionTarget, hoProductionSessionIsTargeted, hoProductionSessionToken, hoProductionSessionDenied, type HoProductionSessionEnv } from "@/lib/ho-production-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  try {
    const { env } = await getCloudflareContext({ async: true }) as unknown as { env: HoProductionSessionEnv };
    if(hoProductionSessionTarget(request,env,"/api/staff-auth/logout","POST")){
      // Logout is intentionally available for an expired or revoked session; never
      // process a support session on the HO surface. Only revoke this password token.
      const token=hoProductionSessionToken(request);
      if(token)await env.PINO_STAFF_PASSWORD_CORE.logout(token);
      return handleStaffLogout(request);
    }
    return handleStaffLogout(request, env);
  } catch (error) {
    if(hoProductionSessionIsTargeted(request))return hoProductionSessionDenied(error);
    return handleStaffLogout(request);
  }
}
