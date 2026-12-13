import { headers } from "next/headers";
import { forbidden,notFound } from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {OpeningEvidenceStageGate} from "./OpeningEvidenceStageGate";
import {BoChecklistStageReview} from "./BoChecklistStageReview";
import {authorizeBoShell} from "@/lib/bo-shell-gate";
import {authorizeChecklistBoStage} from "@/lib/pap2451-checklist-stage-admission.server";
import {configuredChecklistStage,checklistStageRoute,checklistStageNavigationUrl,CHECKLIST_STAGE_HOST,CHECKLIST_STAGE_PATH,type ChecklistStageEnv} from "@/lib/pap2451-checklist-stage-route";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import type {HoEnv} from "@/lib/ho-auth";
export const dynamic="force-dynamic";
/** PAP-764 / PAP-2451: native live list unless exact staging review scope is admitted. */
export default async function OpeningEvidencePage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=new Headers(await headers());
 if(incoming.get("host")!==CHECKLIST_STAGE_HOST.BO)notFound();
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoEnv&BoReadEnv&ChecklistStageEnv};
 const config=configuredChecklistStage(env);
 if(config){
  const actor=await authorizeBoShell(incoming,env).catch(()=>forbidden());
  const url=checklistStageNavigationUrl("https://"+CHECKLIST_STAGE_HOST.BO,CHECKLIST_STAGE_PATH.evidence,await searchParams);
  const route=checklistStageRoute(url,config);
  if(actor.userId===config.boActorId&&route?.surface==="BO"&&route.module==="evidence"){
   const proof=await authorizeChecklistBoStage(url,incoming,env).catch(()=>forbidden());
   return <BoChecklistStageReview proof={proof}/>;
  }
 }
 return <OpeningEvidenceStageGate/>;
}
