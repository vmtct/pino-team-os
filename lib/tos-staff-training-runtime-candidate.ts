// PAP-946: unmounted browser composition, no feature admission or URL override.
// The authenticated TOS parent must supply a fresh verified scope loader.
import {createStaffTrainingMissionReaderCandidate} from "./tos-staff-training-mission-contract-candidate";
import {createStaffTrainingMissionCommandCandidate} from "./tos-staff-training-mission-command-candidate";
import {composeStaffTrainingJournalCandidate,indexedStaffTrainingJournal} from "./tos-staff-training-mission-journal-candidate";
import type {StaffQualification} from "./training-model";
import type {StaffTrainingHost} from "@/app/components/tos-vnext/TosStaffTrainingCandidate";
type Scope=Readonly<{actorId:string;staffMemberId:string;centerId:string}>;
type Ports={loadScope:()=>Promise<Scope|null>;qualifications:(signal:AbortSignal)=>Promise<readonly StaffQualification[]>;nonce:()=>string;fetcher?:typeof fetch;factory?:IDBFactory};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fail=():never=>{throw Error("STAFF_TRAINING_RUNTIME_UNAVAILABLE");};
const id=(x:unknown):x is string=>typeof x==="string"&&uuid.test(x);
export function createStaffTrainingRuntimeCandidate(input:Scope,ports:Ports):StaffTrainingHost{
 if(!id(input.actorId)||!id(input.staffMemberId)||!id(input.centerId))return fail();
 const scope=Object.freeze({actorId:input.actorId,staffMemberId:input.staffMemberId,centerId:input.centerId});
 const verify=async()=>{const s=await ports.loadScope();if(!s||s.actorId!==scope.actorId||s.staffMemberId!==scope.staffMemberId||s.centerId!==scope.centerId)return fail();};
 const fetcher=ports.fetcher??globalThis.fetch.bind(globalThis);
 const catalog="learning/staff-mission-catalog",assignments="learning/staff-mission-assignments";
 type Request={method:"GET"|"POST";path:string;body:Record<string,unknown>;idempotencyKey?:string};
 async function send(r:Request,signal:AbortSignal){
  signal.throwIfAborted();await verify();signal.throwIfAborted();
  const m=/^learning\/staff-mission-assignments(?:\/([0-9a-f-]{36})(\/cancel)?)?$/.exec(r.path);
  if((r.path!==catalog&&!m)||(m?.[1]&&!id(m[1]))||r.body.centerId!==scope.centerId)return fail();
  const write=r.method==="POST";
  if(write&&r.path!==assignments&&!m?.[2]||!write&&m?.[2]||write&&!r.idempotencyKey||!write&&r.idempotencyKey)return fail();
  const headers:Record<string,string>={"x-pino-expected-actor":scope.actorId,"x-pino-expected-staff":scope.staffMemberId};
  let url="/api/tos-learning/"+r.path,body:string|undefined;
  if(write){headers["content-type"]="application/json";headers["idempotency-key"]=r.idempotencyKey!;body=JSON.stringify(r.body);}
  else{const q=new URLSearchParams();for(const [k,v] of Object.entries(r.body)){if(k!=="centerId"&&k!=="limit"&&k!=="afterId")return fail();q.set(k,String(v));}url+="?"+q.toString();}
  const response=await fetcher(url,{method:r.method,headers,body,credentials:"same-origin",cache:"no-store",redirect:"error",signal});
  signal.throwIfAborted();await verify();signal.throwIfAborted();
  const raw:unknown=await response.json();
  signal.throwIfAborted();await verify();signal.throwIfAborted();return {status:response.status,body:raw};
 }
 const reader=createStaffTrainingMissionReaderCandidate(scope,send,verify);
 const command=createStaffTrainingMissionCommandCandidate(scope,{call:send,detail:reader.detail,verify});
 const commands=composeStaffTrainingJournalCandidate(command,indexedStaffTrainingJournal(scope.actorId,command,ports.factory),verify);
 return Object.freeze({reader,commands,nonce:ports.nonce,qualifications:async(signal:AbortSignal)=>{
  signal.throwIfAborted();await verify();signal.throwIfAborted();
  const rows=await ports.qualifications(signal);signal.throwIfAborted();await verify();signal.throwIfAborted();
  if(!Array.isArray(rows)||rows.some(c=>c.staffMemberId!==scope.staffMemberId))return fail();return Object.freeze(rows.map(c=>Object.freeze({...c})));
 }});
}
