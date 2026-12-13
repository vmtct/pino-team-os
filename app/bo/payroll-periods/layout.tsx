/** PAP-2481: route-local review admission; the canonical native page is unchanged. */
import {headers} from "next/headers";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {forbidden} from "next/navigation";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {PAYROLL_PII_STAGE_HOST} from "@/lib/payroll-pii-stage-route";
import {PayrollPiiStagingEntry} from "./PayrollPiiStagingEntry";
import type {ReactNode} from "react";
export default async function PayrollPeriodLayout({children}:{children:ReactNode}){
 const incoming=await headers(),host=incoming.get("host");
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&{APP_ENV?:string;BO_UI_ONLY?:string;PAP2487_PAYROLL_PII_M1_FIXTURE?:string}};
 if(env.APP_ENV!=="staging"||host!==PAYROLL_PII_STAGE_HOST||env.PAP2487_PAYROLL_PII_M1_FIXTURE!=="1")return children;
 if(!boSkeletonEnabled(env,host))forbidden();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access"))forbidden();
 return <PayrollPiiStagingEntry actorId={actor.userId}>{children}</PayrollPiiStagingEntry>;
}
