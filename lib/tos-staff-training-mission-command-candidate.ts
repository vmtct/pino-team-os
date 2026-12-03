// PAP-946: unmounted canonical command adapter, explicit attempt replay only.
// Core remains the sole authority for prerequisites, admission and lifecycle.
import type {StaffTrainingAssignment,StaffTrainingScope} from "./tos-staff-training-mission-contract-candidate";
const fail=():never=>{throw Error("STAFF_TRAINING_COMMAND_UNVERIFIED");};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id=(v:unknown):string=>typeof v==="string"&&uuid.test(v)?v:fail();
const positive=(v:unknown):number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>0?v:fail();
const instant=(v:unknown):string=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v?v:fail();
const text=(v:unknown):string=>typeof v==="string"&&v.trim().length>0?v:fail();
const obj=(v:unknown):Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:fail();
function exact(v:Record<string,unknown>,keys:string[]){if(Object.keys(v).length!==keys.length||!keys.every(k=>Object.hasOwn(v,k)))return fail();}
type Scope=StaffTrainingScope&Readonly<{actorId:string}>;
type Attempt=Readonly<{actorId:string;centerId:string;staffMemberId:string;missionId:string;key:string;action:"REGISTER"}|{actorId:string;centerId:string;staffMemberId:string;missionId:string;key:string;action:"CANCEL";assignmentId:string;expectedVersion:number}>;
type Wire={method:"POST";path:string;body:{centerId:string;missionId:string}|{centerId:string;expectedVersion:number};idempotencyKey:string};
type Ports={call:(request:Wire,signal:AbortSignal)=>Promise<{status:number;body:unknown}>;detail:(id:string,signal:AbortSignal)=>Promise<StaffTrainingAssignment>;verify:()=>Promise<void>};
export function createStaffTrainingMissionCommandCandidate(input:Scope,ports:Ports){
 const scope=Object.freeze({actorId:id(input.actorId),centerId:id(input.centerId),staffMemberId:id(input.staffMemberId)});
 const key=(nonce:string)=>"staff-training-v1:"+id(nonce);
 const guard=async(signal:AbortSignal)=>{signal.throwIfAborted();await ports.verify();signal.throwIfAborted();};
 function prepareRegister(missionId:string,nonce:string):Attempt{return Object.freeze({...scope,missionId:id(missionId),key:key(nonce),action:"REGISTER"});}
 function prepareCancel(a:StaffTrainingAssignment,nonce:string):Attempt{
  if(a.staffMemberId!==scope.staffMemberId||a.status!=="ASSIGNED"||a.cancelWindowOpen!==true||a.version!==1)return fail();
  return Object.freeze({...scope,missionId:id(a.missionId),key:key(nonce),action:"CANCEL",assignmentId:id(a.id),expectedVersion:a.version});
 }
 function parseAttempt(raw:Attempt):Attempt{
  const a=obj(raw),base=["actorId","centerId","staffMemberId","missionId","key","action"];
  if(a.actorId!==scope.actorId||a.centerId!==scope.centerId||a.staffMemberId!==scope.staffMemberId||typeof a.key!=="string"||!a.key.startsWith("staff-training-v1:")||key(a.key.slice(18))!==a.key)return fail();
  if(a.action==="REGISTER"){exact(a,base);return prepareRegister(id(a.missionId),a.key.slice(18));}
  if(a.action!=="CANCEL")return fail();
  exact(a,[...base,"assignmentId","expectedVersion"]);if(a.expectedVersion!==1)return fail();
  return Object.freeze({...scope,missionId:id(a.missionId),key:a.key,action:"CANCEL",assignmentId:id(a.assignmentId),expectedVersion:a.expectedVersion});
 }
 let flight=false;
 async function execute(raw:Attempt,signal:AbortSignal){
  const a=parseAttempt(raw);
  if(flight)return fail();flight=true;
  try{
   await guard(signal);
   const base="learning/staff-mission-assignments";
   const r=await ports.call(a.action==="REGISTER"?{method:"POST",path:base,body:{centerId:a.centerId,missionId:a.missionId},idempotencyKey:a.key}:{method:"POST",path:base+"/"+a.assignmentId+"/cancel",body:{centerId:a.centerId,expectedVersion:a.expectedVersion},idempotencyKey:a.key},signal);
   signal.throwIfAborted();if(r.status!==200)return fail();
   const envelope=obj(r.body);exact(envelope,["data"]);const receipt=obj(envelope.data);
   let assignmentId:string;
   if(a.action==="REGISTER"){
    exact(receipt,["id","centerId","missionId","staffMemberId","missionVersion","plsValueSnapshot","assignedAt","missionCode","missionName"]);
    if(receipt.centerId!==scope.centerId||receipt.missionId!==a.missionId||receipt.staffMemberId!==scope.staffMemberId)return fail();
    assignmentId=id(receipt.id);positive(receipt.missionVersion);instant(receipt.assignedAt);text(receipt.missionCode);text(receipt.missionName);
    if(typeof receipt.plsValueSnapshot!=="number"||!Number.isSafeInteger(receipt.plsValueSnapshot)||receipt.plsValueSnapshot<0)return fail();
   }else{
    exact(receipt,["id","assignmentId","version","action","source","statusBefore","statusAfter","reason","occurredAt"]);
    id(receipt.id);instant(receipt.occurredAt);assignmentId=id(receipt.assignmentId);
    if(assignmentId!==a.assignmentId||receipt.version!==a.expectedVersion+1||receipt.action!=="CANCEL"||receipt.source!=="TOS"||receipt.statusBefore!=="ASSIGNED"||receipt.statusAfter!=="CANCELLED"||receipt.reason!==null)return fail();
   }
   await guard(signal);const detail=await ports.detail(assignmentId,signal);await guard(signal);
   if(detail.id!==assignmentId||detail.staffMemberId!==scope.staffMemberId||detail.missionId!==a.missionId)return fail();
   if(a.action==="REGISTER"){
    if(detail.assignedAt!==receipt.assignedAt||detail.missionCode!==receipt.missionCode||detail.missionName!==receipt.missionName||detail.plsValueSnapshot!==receipt.plsValueSnapshot)return fail();
   }else if(detail.status!=="CANCELLED"||detail.version!==receipt.version||detail.cancelWindowOpen)return fail();
   return Object.freeze({attempt:a,assignment:detail});
  }finally{flight=false;}
 }
 return Object.freeze({prepareRegister,prepareCancel,parseAttempt,execute});
}
