import {authorizeM11OpeningPage} from "@/lib/bo-m11-opening-render.server";
import {M11_OPENING_PAGE} from "@/lib/bo-m11-opening-contract";
import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import OpeningEvidenceDetail from "./OpeningEvidenceDetail";
import {openingEvidencePageSubject} from "@/lib/opening-evidence-page-route";
import {BoChecklistStageReview} from "../../BoChecklistStageReview";
import {authorizeChecklistBoStage} from "@/lib/pap2451-checklist-stage-admission.server";
import {configuredChecklistStage,checklistStageRoute,checklistStageNavigationUrl,CHECKLIST_STAGE_HOST,CHECKLIST_STAGE_PATH,CHECKLIST_STAGE_RECEIPT,CHECKLIST_STAGE_BYPASS,type ChecklistStageEnv} from "@/lib/pap2451-checklist-stage-route";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import type {HoEnv} from "@/lib/ho-auth";
type Props={params:Promise<{subjectType:string;receiptId:string}>;searchParams:Promise<Record<string,string|string[]|undefined>>};
export const dynamic="force-dynamic";
export default async function Page({params,searchParams}:Props){
 const incoming=new Headers(await headers());

 const [{subjectType,receiptId},query]=await Promise.all([params,searchParams]);
 const subject=openingEvidencePageSubject(subjectType);
 if(!subject||!/^[0-9a-f-]{36}$/.test(receiptId))notFound();
 if(incoming.get("host")==="bo.pinohouse.art"){
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv};
  const actor=await authorizeM11OpeningPage(incoming,env,M11_OPENING_PAGE+"/"+subjectType+"/"+receiptId,query);
  return <OpeningEvidenceDetail subjectType={subject} receiptId={receiptId} activeTab={typeof query.tab==="string"?query.tab:undefined} productionActor={actor.userId} productionCenter={query.centerId as string}/>;
 }
 if(incoming.get("host")!==CHECKLIST_STAGE_HOST.BO)notFound();
 if(receiptId===CHECKLIST_STAGE_RECEIPT||receiptId===CHECKLIST_STAGE_BYPASS){
  if(subjectType!=="class")notFound();
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoEnv&BoReadEnv&ChecklistStageEnv};
  const config=configuredChecklistStage(env);
  if(!config)notFound();
  const url=checklistStageNavigationUrl("https://"+CHECKLIST_STAGE_HOST.BO,receiptId===CHECKLIST_STAGE_BYPASS?CHECKLIST_STAGE_PATH.bypass:CHECKLIST_STAGE_PATH.receipt,query);
  const route=checklistStageRoute(url,config);
  if(!route||route.surface!=="BO"||route.module!=="evidence"||!route.detail)notFound();
  const proof=await authorizeChecklistBoStage(url,incoming,env).catch(()=>forbidden());
  return <BoChecklistStageReview proof={proof} detail bypass={receiptId===CHECKLIST_STAGE_BYPASS} tab={route.tab}/>;
 }
 return <OpeningEvidenceDetail subjectType={subject} receiptId={receiptId} activeTab={typeof query.tab==="string"?query.tab:undefined}/>;
}
