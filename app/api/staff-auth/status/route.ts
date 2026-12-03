import { getCloudflareContext } from "@opennextjs/cloudflare";
import { hoProductionSessionTarget, hoProductionSessionIsTargeted, verifyHoProductionSession, hoProductionSessionDenied, type HoProductionSessionEnv } from "@/lib/ho-production-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function GET(request: Request): Promise<Response> {
  const token = cookie(request, "pino_staff_password_session");
  if (!token && !hoProductionSessionIsTargeted(request)) return Response.json({ data: { authenticated: false } }, { status: 200, headers: { "cache-control": "no-store" } });
  try {
    const { env } = await getCloudflareContext({ async: true }) as unknown as { env: HoProductionSessionEnv };
    const ho=hoProductionSessionTarget(request,env,"/api/staff-auth/status","GET");
    if(!token)return Response.json({data:{authenticated:false}},{status:200,headers:{"cache-control":"no-store"}});
    const session = ho ? await verifyHoProductionSession(request,env,token) : await env.PINO_STAFF_PASSWORD_CORE.status(token);
    return Response.json({ data: { authenticated: true, ...session } }, { status: 200, headers: { "cache-control": "no-store" } });
  } catch (error) {
    if(hoProductionSessionIsTargeted(request)){
      const denied=hoProductionSessionDenied(error);
      if(denied.status===404||denied.status===503)return denied;
    }
    return Response.json({ data: { authenticated: false } }, { status: 200, headers: { "cache-control": "no-store" } });
  }
}

function cookie(request: Request, name: string): string {
  return request.headers.get("cookie")?.split(";").map(v => v.trim()).find(v => v.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";
}
