import { getCloudflareContext } from "@opennextjs/cloudflare";
import { hoProductionSessionTarget, hoProductionSessionIsTargeted, verifyHoProductionSession, acceptHoProductionIssuedSession, hoProductionSessionDenied, type HoProductionSessionEnv } from "@/lib/ho-production-session";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

export async function POST(request: Request): Promise<Response> {
  const token = cookie(request, "pino_staff_password_session");
  if (!token && !hoProductionSessionIsTargeted(request)) return Response.json({ error: { message: "Phiên đăng nhập không hợp lệ." } }, { status: 401 });
  let ho=false;
  try {
    const { env } = await getCloudflareContext({ async: true }) as unknown as { env: HoProductionSessionEnv };
    ho=hoProductionSessionTarget(request,env,"/api/staff-auth/change-password","POST");
    const body = await request.json() as { password?: string };
    const password = typeof body.password === "string" ? body.password : "";
    if (password.length < 10 || password.length > 128) {
      return Response.json({ error: { message: "Mật khẩu mới phải có từ 10 đến 128 ký tự." } }, { status: 400 });
    }
    const prior=ho?await verifyHoProductionSession(request,env,token):null;
    if(prior && !prior.passwordChangeRequired)return Response.json({error:{message:"Password change not required"}},{status:403,headers:{"cache-control":"no-store"}});
    const result = await env.PINO_STAFF_PASSWORD_CORE.changePassword(token, { password });
    if(ho)await acceptHoProductionIssuedSession(request,env,result,false,prior!.userId);
    const headers = new Headers({ "cache-control": "no-store" });
    headers.append("set-cookie", `pino_staff_password_session=${result.token}; Path=/; HttpOnly; Secure; SameSite=Strict; Max-Age=2592000`);
    return Response.json({ data: { changed: true, passwordChangeRequired: false } }, { status: 200, headers });
  } catch (error) {
    if(ho || hoProductionSessionIsTargeted(request))return hoProductionSessionDenied(error);
    const message = error instanceof Error && error.message ? error.message : "Không thể đổi mật khẩu.";
    return Response.json({ error: { message } }, { status: 400, headers: { "cache-control": "no-store" } });
  }
}

function cookie(request: Request, name: string): string {
  return request.headers.get("cookie")?.split(";").map(value => value.trim())
    .find(value => value.startsWith(`${name}=`))?.slice(name.length + 1) ?? "";
}
