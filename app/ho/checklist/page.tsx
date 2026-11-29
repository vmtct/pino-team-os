import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {authorizeChecklistHoStage} from "@/lib/pap2451-checklist-stage-admission.server";
import {configuredChecklistStage,checklistStageRoute,checklistStageNavigationUrl,CHECKLIST_STAGE_HOST,CHECKLIST_STAGE_PATH,type ChecklistStageEnv} from "@/lib/pap2451-checklist-stage-route";
import type {HoEnv} from "@/lib/ho-auth";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import {HoChecklistStageReview} from "./HoChecklistStageReview";
export const dynamic="force-dynamic";
/** PAP-2451: exact authenticated staging review, no live Checklist command port. */
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=new Headers(await headers());
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoEnv&BoReadEnv&ChecklistStageEnv};
 const config=configuredChecklistStage(env);
 if(!config||incoming.get("host")!==CHECKLIST_STAGE_HOST.HO)notFound();
 const url=checklistStageNavigationUrl("https://"+CHECKLIST_STAGE_HOST.HO,CHECKLIST_STAGE_PATH.HO,await searchParams);
 const route=checklistStageRoute(url,config);
 if(!route||route.surface!=="HO")notFound();
 const proof=await authorizeChecklistHoStage(url,incoming,env).catch(()=>forbidden());
 return <HoChecklistStageReview proof={proof} record={route.record}/>;
}
