/** PAP-2481: route-local review admission; the canonical native page is unchanged. */
import {headers} from "next/headers";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {forbidden} from "next/navigation";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {PAYROLL_PII_STAGE_HOST} from "@/lib/payroll-pii-stage-route";
import {PayrollPiiStagingEntry} from "./PayrollPiiStagingEntry";
import {M11PayrollPhaseRProvider} from "./PayrollPiiReviewContext";
import {m11BoNativeBeEnabled,type BoM11NativeEnv} from "@/lib/bo-m11-native-be";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import type {ReactNode} from "react";
export default async function PayrollPeriodLayout({children}:{children:ReactNode}){
 const incoming=await headers(),host=incoming.get("host");
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&BoM11NativeEnv&{PAP2487_PAYROLL_PII_M1_FIXTURE?:string}};
 if(m11BoNativeBeEnabled(env,host??"")){
  const scope=incoming.get(M11_BO_CENTER_HEADER);
  if(incoming.get(M11_BO_ROUTE_HEADER)!=="/bo/payroll-periods"||scope===null)forbidden();
  try{await authorizeM11BoOperations(new Headers(incoming),env,"/bo/payroll-periods",scope==="none"?null:scope);}catch{forbidden();}
  return <M11PayrollPhaseRProvider>{children}</M11PayrollPhaseRProvider>;
 }
 if(env.APP_ENV!=="staging"||host!==PAYROLL_PII_STAGE_HOST||env.PAP2487_PAYROLL_PII_M1_FIXTURE!=="1")return children;
 if(!boSkeletonEnabled(env,host))forbidden();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access"))forbidden();
 return <PayrollPiiStagingEntry actorId={actor.userId}>{children}</PayrollPiiStagingEntry>;
}
