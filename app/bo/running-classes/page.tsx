import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {notFound,forbidden} from "next/navigation";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {BoOperationalView} from "../BoOperationalView";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {isBoStagingHost} from "@/lib/bo-skeleton-routing";
import {normalizeHostname} from "@/lib/host-boundary";

import {runningClassSearchParams} from "./running-class-review-query";
import {parseRunningClassStageQuery} from "./running-class-stage-admission";
import {RunningClassNativeEntry} from "./RunningClassNativeEntry";
import {BoChecklistStageReview} from "../opening-evidence/BoChecklistStageReview";
import {authorizeChecklistBoStage} from "@/lib/pap2451-checklist-stage-admission.server";
import {configuredChecklistStage,checklistStageRoute,checklistStageNavigationUrl,CHECKLIST_STAGE_HOST,CHECKLIST_STAGE_PATH,type ChecklistStageEnv} from "@/lib/pap2451-checklist-stage-route";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import {m11BoNativeBeEnabled} from "@/lib/bo-m11-native-be";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import {configuredChecklistRuntime,type ChecklistRuntimeEnv} from "@/lib/checklist-runtime-ingress";
export const dynamic="force-dynamic";
export default async function BoRunningClassesPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=await headers();
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&BoReadEnv&ChecklistStageEnv&ChecklistRuntimeEnv};
 const host=normalizeHostname(incoming.get("host")??"");
 if(m11BoNativeBeEnabled(env,host)){
  const selected=incoming.get(M11_BO_CENTER_HEADER);
  if(incoming.get(M11_BO_ROUTE_HEADER)!=="/bo/running-classes"||selected===null)notFound();
  await authorizeM11BoOperations(new Headers(incoming),env,"/bo/running-classes",selected==="none"?null:selected).catch(()=>forbidden());
  const actor=await authorizeBoShell(new Headers(incoming),env).catch(()=>forbidden());
  if(!actor.permissionKeys.includes("membership.subscription.view"))forbidden();
  return <RunningClassNativeEntry expectedActorId={actor.userId} productionReadUser={{displayName:actor.displayName}}/>;
 }
 if(env.APP_ENV==="staging"||isBoStagingHost(host)){if(host!=="bo.staging.pinohouse.art"||!boSkeletonEnabled(env,host))notFound();}
 else return <BoOperationalView view="running-classes"/>;
 const query=await searchParams;
 const actor=await authorizeBoShell(new Headers(incoming),env).catch(()=>forbidden());
 const config=configuredChecklistStage(env);
 const url=checklistStageNavigationUrl("https://"+CHECKLIST_STAGE_HOST.BO,CHECKLIST_STAGE_PATH.class,query);
 const route=config&&checklistStageRoute(url,config);
 if(config&&actor.userId===config.boActorId&&route?.surface==="BO"&&route.module==="class"){
  const proof=await authorizeChecklistBoStage(url,new Headers(incoming),env).catch(()=>forbidden());
  return <BoChecklistStageReview proof={proof}/>;
 }
 if(parseRunningClassStageQuery(runningClassSearchParams(query))===null)notFound();
 if(configuredChecklistRuntime(env))return <RunningClassNativeEntry expectedActorId={actor.userId} checklistRuntime/>;
 return <RunningClassNativeEntry expectedActorId={actor.userId}/>;

}
