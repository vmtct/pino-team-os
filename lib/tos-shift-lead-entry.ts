/** PAP-944: authenticated desktop entry, not quote or station-wide mutation authority. */
const canonical=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const isId=(x:unknown):x is string=>typeof x==="string"&&canonical.test(x);
const object=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
type Read=(path:string,body?:Readonly<Record<string,string>>)=>Promise<unknown>;
export type ShiftLeadEntryProof=Readonly<{userId:string;staffMemberId:string;centerId:string;sessionId:string;assignmentId:string;workDate:string;handoffReady:boolean;handoffRecorded:boolean}>;
const day=(v:unknown):v is string=>typeof v==="string"&&/^\d{4}-\d{2}-\d{2}$/.test(v);
/** The Core custom-role grant opens only the workspace; no session or command proof. */
export type ShiftLeadWorkspaceAccess=Readonly<{userId:string;staffMemberId:string;centerId:string;workDate:string}>;
export async function resolveShiftLeadWorkspaceAccess(read:Read,centerId:string):Promise<ShiftLeadWorkspaceAccess|null>{
 if(!isId(centerId))return null;
 try{
  const grant=await read("/duty/station-shift/admission",{centerId});
  if(!object(grant)||!isId(grant.userId)||!isId(grant.staffMemberId)||grant.centerId!==centerId||!day(grant.workDate))return null;
  return Object.freeze({userId:grant.userId,staffMemberId:grant.staffMemberId,centerId,workDate:grant.workDate});
 }catch{return null}
}
export function matchesWorkspaceAccess(access:ShiftLeadWorkspaceAccess,proof:ShiftLeadEntryProof):boolean{
 return access.userId===proof.userId&&access.staffMemberId===proof.staffMemberId&&access.centerId===proof.centerId;
}
function validSession(v:unknown,staffId:string,centerId:string):v is Record<string,unknown>&{id:string;assignmentId:string;workDate:string}{
 return object(v)&&isId(v.id)&&isId(v.assignmentId)&&v.staffMemberId===staffId&&v.centerId===centerId&&v.status==="OPEN"&&day(v.workDate);
}
export async function resolveShiftLeadEntry(read:Read,centerId:string):Promise<ShiftLeadEntryProof|null>{
 if(!isId(centerId))return null;
 try{
  const actor=await read("/context");
  if(!object(actor)||actor.founderMode!==false||!isId(actor.userId)||!isId(actor.staffMemberId)||
    !Array.isArray(actor.centers)||!actor.centers.some(c=>object(c)&&c.id===centerId))return null;
  const current=await read("/timekeeping/current",{centerId});
  if(!validSession(current,actor.staffMemberId,centerId))return null;
  const handoff=await read("/duty/leader-handoff",{centerId,workDate:current.workDate,sessionId:current.id});
  if(!object(handoff)||handoff.eligible!==true||typeof handoff.ready!=="boolean"||
    !(handoff.receipt===null||(object(handoff.receipt)&&handoff.receipt.sessionId===current.id)))return null;
  const fresh=await read("/timekeeping/current",{centerId});
  if(!validSession(fresh,actor.staffMemberId,centerId)||fresh.id!==current.id||fresh.assignmentId!==current.assignmentId||fresh.workDate!==current.workDate)return null;
  return Object.freeze({userId:actor.userId,staffMemberId:actor.staffMemberId,centerId,sessionId:current.id,assignmentId:current.assignmentId,workDate:current.workDate,handoffReady:handoff.ready,handoffRecorded:handoff.receipt!==null});
 }catch{return null}
}