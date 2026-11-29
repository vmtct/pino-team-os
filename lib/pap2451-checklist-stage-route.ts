/** PAP-2451 / SCH-OPENING-EVIDENCE. Staging fixture admission is environment-owned,
 * never a URL toggle or a live capability grant. TOS pathname admission awaits PAP-2450.
 */
export type ChecklistStageEnv={APP_ENV?:string;BO_UI_ONLY?:string;CHECKLIST_M1_REVIEW?:string;CHECKLIST_M1_REVIEW_CENTER_ID?:string;BO_CHECKLIST_M1_REVIEW_ACTOR_ID?:string;TOS_CHECKLIST_M1_REVIEW_ACTOR_ID?:string};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export const CHECKLIST_STAGE_HOST={HO:"ho.staging.pinohouse.art",BO:"bo.staging.pinohouse.art",TOS:"tos.staging.pinohouse.art"} as const;
export const CHECKLIST_STAGE_CLASS="RUNNING-CLASS-MOCK-001";
export const CHECKLIST_STAGE_RECEIPT="00000000-0000-7000-8000-000000000001";
export const CHECKLIST_STAGE_BYPASS="00000000-0000-7000-8000-000000000006";
const evidence="/bo/opening-evidence";
export const CHECKLIST_STAGE_PATH={HO:"/ho/checklist",class:"/bo/running-classes",evidence,receipt:evidence+"/class/"+CHECKLIST_STAGE_RECEIPT,bypass:evidence+"/class/"+CHECKLIST_STAGE_BYPASS} as const;
const mockCenter="00000000-0000-7000-8000-000000000002";
export type ChecklistStageConfig=Readonly<{centerId:string;boActorId:string;tosActorId:string}>;
export function configuredChecklistStage(env:ChecklistStageEnv):ChecklistStageConfig|null{
 const centerId=env.CHECKLIST_M1_REVIEW_CENTER_ID,boActorId=env.BO_CHECKLIST_M1_REVIEW_ACTOR_ID,tosActorId=env.TOS_CHECKLIST_M1_REVIEW_ACTOR_ID;
 if(env.APP_ENV!=="staging"||env.BO_UI_ONLY!=="enabled"||env.CHECKLIST_M1_REVIEW!=="enabled"||!centerId||!boActorId||!tosActorId||![centerId,boActorId,tosActorId].every(v=>uuid.test(v))||centerId===mockCenter||boActorId===tosActorId||centerId===boActorId||centerId===tosActorId)return null;
 return Object.freeze({centerId,boActorId,tosActorId});
}
export type ChecklistStageRoute={surface:"HO";record:boolean}|{surface:"BO";module:"class";centerId:string;record:boolean;detail:boolean;tab:"detail"|"enrollment"|"checklist"|"history"}|{surface:"BO";module:"evidence";centerId:string;detail:boolean;tab:"overview"|"checklist"|"history"};
const only=(q:URLSearchParams,keys:readonly string[])=>[...q.keys()].every(k=>keys.includes(k)&&q.getAll(k).length===1&&!!q.get(k));
export function checklistStageRoute(url:URL,config:Pick<ChecklistStageConfig,"centerId">):ChecklistStageRoute|null{
 if(url.hash||url.username||url.password)return null;
 const q=url.searchParams;
 if(url.origin==="https://"+CHECKLIST_STAGE_HOST.HO&&url.pathname===CHECKLIST_STAGE_PATH.HO){
  if(!only(q,["record"])||(q.has("record")&&q.get("record")!=="CHECKLIST-MOCK-001"))return null;
  return {surface:"HO",record:q.has("record")};
 }
 if(url.origin!=="https://"+CHECKLIST_STAGE_HOST.BO)return null;
 if(q.has("centerId")&&q.get("centerId")!==config.centerId)return null;
 if(url.pathname===CHECKLIST_STAGE_PATH.class){
  if(!only(q,["centerId","record","surface","tab"])||(q.has("record")&&q.get("record")!==CHECKLIST_STAGE_CLASS)||(q.has("surface")&&(q.get("surface")!=="detail"||!q.has("record")))||(q.has("tab")&&!q.has("surface")))return null;
  const tab=q.get("tab")??"detail";
  if(tab!=="detail"&&tab!=="enrollment"&&tab!=="checklist"&&tab!=="history")return null;
  return {surface:"BO",module:"class",centerId:config.centerId,record:q.has("record"),detail:q.has("surface"),tab};
 }
 const bypass=url.pathname===CHECKLIST_STAGE_PATH.bypass,detail=url.pathname===CHECKLIST_STAGE_PATH.receipt||bypass;
 if(!detail&&url.pathname!==CHECKLIST_STAGE_PATH.evidence)return null;
 if(!only(q,detail?["centerId","tab"]:["centerId"])||(bypass&&q.get("centerId")!==config.centerId))return null;
 const requested=q.get("tab")??(detail&&!bypass?"checklist":"overview");
 const tab=requested==="evidence"&&!bypass?"checklist":requested;
 if(tab!=="overview"&&tab!=="checklist"&&tab!=="history")return null;
 return {surface:"BO",module:"evidence",centerId:config.centerId,detail,tab};
}
export type ChecklistBoStageRoute=Extract<ChecklistStageRoute,{surface:"BO"}>;
export function checklistBoPermissions(module:ChecklistBoStageRoute["module"],keys:readonly string[]){
 const required=module==="class"?["team.bo.access","delivery.schedule.manage"]:["team.bo.access","delivery.opening_evidence.view","delivery.opening_evidence.review"];
 return required.every(key=>keys.includes(key));
}

/** Navigation only; real stage config and principal are independently checked on the page. */
export function checklistStageNavigationUrl(origin:string,path:string,query:Record<string,string|string[]|undefined>){
 const url=new URL(path,origin);
 for(const [key,value] of Object.entries(query)){
  if(["utm_source","utm_medium","utm_campaign","utm_term","utm_content"].includes(key))continue;
  if(typeof value==="string")url.searchParams.append(key,value);
  else if(Array.isArray(value))for(const item of value)url.searchParams.append(key,item);
 }
 return url;
}

/** Auth-return URL syntax only. This never proves access or enables a fixture. */
export function checklistBoReturnTo(path:string,q:URLSearchParams):string|null{
 const centerId=q.get("centerId")??"";
 if(centerId&&!uuid.test(centerId))return null;
 const url=new URL(path,"https://"+CHECKLIST_STAGE_HOST.BO);
 url.search=q.toString();
 const route=checklistStageRoute(url,{centerId});
 if(!route||route.surface!=="BO"||(route.module==="class"&&!route.record)||(route.module==="evidence"&&!route.detail))return null;
 return path+(url.search||"");
}
