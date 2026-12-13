import { targetsHoProductionHost, decideHoProductionIngress, hoProductionFounderCohort, type HoProductionAdmissionEnv } from "./ho-production-admission";
import { authorizeHoProductionShell, type HoEnv } from "./ho-auth";
import { BoShellGateError } from "./bo-shell-gate";
import type { StaffPasswordEnv } from "./staff-password-core";

export type HoProductionSessionEnv = StaffPasswordEnv & HoProductionAdmissionEnv & Partial<Pick<HoEnv,"PINO_BO_CORE">>;
type SessionState = Awaited<ReturnType<StaffPasswordEnv["PINO_STAFF_PASSWORD_CORE"]["status"]>>;

export function hoProductionSessionIsTargeted(request: Request): boolean {
  return targetsHoProductionHost(request.headers.get("host")??"") || targetsHoProductionHost(new URL(request.url).host);
}

/** Separate exact facade fence, even when invoked without middleware. */
export function hoProductionSessionTarget(request: Request, env: HoProductionAdmissionEnv, path: string, method: string): boolean {
  const decision = decideHoProductionIngress(request,env);
  if (decision === "not_targeted") return false;
  if (decision !== "application" || new URL(request.url).pathname !== path || request.method !== method) throw new BoShellGateError(404,"Not found");
  return true;
}

export function hoProductionSessionToken(request: Request): string {
  return request.headers.get("cookie")?.split(";").map(part=>part.trim()).find(part=>part.startsWith("pino_staff_password_session="))?.slice("pino_staff_password_session=".length) ?? "";
}

/** Core status proves a live canonical password session. A pending first-password
 * change can use only the canonical session flow; it never confers HO data access.
 * Core resolve intentionally rejects password-change-required sessions before Founder
 * authorization. Recheck live Founder proof immediately after the change. */
export async function verifyHoProductionSession(request: Request, env: HoProductionSessionEnv, token: string, expectedUserId?: string, allowPasswordTransition = true): Promise<SessionState> {
  if(decideHoProductionIngress(request,env)!=="application")throw new BoShellGateError(404,"Not found");
  const cohort=hoProductionFounderCohort(request.headers.get("host")??"",env);
  if(!cohort)throw new BoShellGateError(404,"Not found");
  if(!token || /[;\s\x00-\x1f]/.test(token))throw new BoShellGateError(401,"Session denied");
  if(!env.PINO_BO_CORE)throw new BoShellGateError(503,"HO authorization unavailable");
  const status=await env.PINO_STAFF_PASSWORD_CORE.status(token);
  if(!status || typeof status.userId!=="string" || !cohort.includes(status.userId) || (expectedUserId!==undefined && status.userId!==expectedUserId) || typeof status.passwordChangeRequired!=="boolean")throw new BoShellGateError(403,"HO session denied");
  const headers=new Headers({host:request.headers.get("host")??"",cookie:"pino_staff_password_session="+token});
  try {
    const proof=await authorizeHoProductionShell(headers,env as HoEnv);
    if(proof.userId!==status.userId || status.passwordChangeRequired)throw new BoShellGateError(403,"HO session denied");
  } catch(error) {
    if(!(allowPasswordTransition && status.passwordChangeRequired && error instanceof BoShellGateError && error.status===403 && error.code==="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED"))throw error;
  }
  return status;
}

/** Never return an unadmitted newly issued token. Revocation uses the existing
 * Core session command, not credential or permission changes. */
export async function acceptHoProductionIssuedSession(request: Request,env:HoProductionSessionEnv,result:{token:string;userId:string;passwordChangeRequired:boolean},allowPasswordTransition=true,expectedUserId=result.userId):Promise<void>{
  try {
    if(result.userId!==expectedUserId)throw new BoShellGateError(403,"HO session denied");
    const status=await verifyHoProductionSession(request,env,result.token,expectedUserId,allowPasswordTransition);
    if(status.passwordChangeRequired!==result.passwordChangeRequired)throw new BoShellGateError(403,"HO session denied");
  }catch(error){
    try{await env.PINO_STAFF_PASSWORD_CORE.logout(result.token);}catch{/* No cookie or credential returned on a failed revocation. */}
    throw error;
  }
}

export function hoProductionSessionDenied(error:unknown):Response{
  const status=error instanceof BoShellGateError?error.status:401;
  return Response.json({error:{message:status===404?"Not Found":"HO session denied"}},{status,headers:{"cache-control":"no-store"}});
}
