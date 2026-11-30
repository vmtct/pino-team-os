/** PAP-2451: client revalidation of server-admitted fixture, read only. */
import {surfaceSession} from "./workspace-adapters/session";
import {checklistBoPermissions,CHECKLIST_STAGE_HOST,type ChecklistBoStageRoute} from "./pap2451-checklist-stage-route";
import {parseEvidenceRow} from "./bo-opening-evidence-api";
import {parseRunningClassBootstrap} from "@/app/bo/running-classes/running-class-provider";
export type ChecklistStageProof={surface:"HO";actorId:string}|{surface:"BO";actorId:string;centerId:string;module:ChecklistBoStageRoute["module"]};
export async function verifyChecklistStageClient(proof:ChecklistStageProof,origin:string,signal:AbortSignal,fetcher:typeof fetch=fetch){
 if(origin!=="https://"+CHECKLIST_STAGE_HOST[proof.surface])throw Error("Wrong review host");
 const session=surfaceSession(proof.surface,origin,fetcher,proof.surface==="BO"?{id:proof.centerId,source:"centers"}:undefined);
 try{
  const check=async()=>{
   const actor=await session.refresh(signal);
   if(actor.userId!==proof.actorId||!session.context.authorize("team.bo.access"))throw Error("Review actor changed");
   if(proof.surface==="BO"&&!checklistBoPermissions(proof.module,actor.permissionKeys))throw Error("Review permission denied");
  };
  await check();
  if(proof.surface==="BO"){
   const q=new URLSearchParams({centerId:proof.centerId});
   const ctx=await session.json("context?"+q,signal) as {userId?:unknown;surface?:unknown;entitled?:unknown;permissionKeys?:unknown};
   if(!ctx||ctx.userId!==proof.actorId||ctx.surface!=="BO"||ctx.entitled!==true||!Array.isArray(ctx.permissionKeys)||!ctx.permissionKeys.every(k=>typeof k==="string")||!checklistBoPermissions(proof.module,ctx.permissionKeys))throw Error("Scoped review denied");
   if(proof.module==="class")parseRunningClassBootstrap(await session.json("delivery/bootstrap-state?"+q,signal),proof.centerId);
   else{
    q.set("offset","0");q.set("limit","1");q.set("subjectType","CLASS");
    const data=await session.json("opening-evidence?"+q,signal) as {rows?:unknown;total?:unknown};
    if(!data||!Array.isArray(data.rows)||data.rows.length>1||typeof data.total!=="number"||!Number.isSafeInteger(data.total)||data.total<data.rows.length)throw Error("Review read denied");
    for(const row of data.rows)if(parseEvidenceRow(row,proof.centerId).subjectType!=="CLASS")throw Error("Wrong review subject");
   }
  }
  await check();signal.throwIfAborted();
  return Object.freeze({...proof});
 }finally{session.dispose();}
}
