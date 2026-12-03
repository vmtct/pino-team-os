/** PAP-2425 / PAP-847. Unmounted BO Staff action custody. Core authorizes and settles PLS.
 * One durable attempt per actor, including across Center switches. No automatic retry.
 */
import {createStaffMissionCommandCandidate,type StaffMissionOutcome} from "@/lib/staff-mission-command-candidate";
import {parseStaffMissionAssignment,type StaffMissionAssignment} from "@/lib/staff-mission-core-contract";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const fail=():never=>{throw Error("STAFF_MISSION_ACTION_UNRECONCILED");};
const id=(v:unknown):string=>typeof v==="string"&&uuid.test(v)?v:fail();
type Action="COMPLETE"|"REOPEN";
type Scope=Readonly<{actorId:string;centerId:string}>;
type Attempt=Readonly<Scope&{assignmentId:string;staffMemberId:string;missionId:string;expectedVersion:number;idempotencyKey:string;action:Action;reason:string|null}>;
type Proof=Scope&{authorize:(permission:string)=>boolean};
type Journal={read:()=>Promise<unknown>;reserve:(a:Attempt)=>Promise<boolean>;complete:(a:Attempt)=>Promise<void>};
const permission=(a:Action)=>a==="COMPLETE"?"staff.mission_assignment.complete":"staff.mission_assignment.reopen";
export function staffMissionActionAllowed(proof:Proof,action:Action,row:StaffMissionAssignment){
 return proof.authorize("team.bo.access")&&proof.authorize("staff.mission_assignment.view")&&proof.authorize(permission(action))&&
  (action==="COMPLETE"?row.status==="ASSIGNED":row.status==="COMPLETED");
}
function parse(raw:unknown):Attempt{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return fail();
 const a=raw as Record<string,unknown>;
 const keys=["actorId","centerId","assignmentId","staffMemberId","missionId","expectedVersion","idempotencyKey","action","reason"];
 if(Object.keys(a).length!==keys.length||!keys.every(k=>Object.hasOwn(a,k)))return fail();
 const action=a.action;
 if(action!=="COMPLETE"&&action!=="REOPEN")return fail();
 const version=a.expectedVersion;
 if(typeof version!=="number"||!Number.isSafeInteger(version)||version<1||version>=Number.MAX_SAFE_INTEGER)return fail();
 const key=a.idempotencyKey;
 if(typeof key!=="string"||!key.startsWith("bo-staff-mission-v1:")||!uuid.test(key.slice(20)))return fail();
 const reason=a.reason;
 if(action==="COMPLETE"?reason!==null:typeof reason!=="string"||reason!==reason.trim()||reason.length<10||reason.length>500)return fail();
 return Object.freeze({actorId:id(a.actorId),centerId:id(a.centerId),assignmentId:id(a.assignmentId),staffMemberId:id(a.staffMemberId),missionId:id(a.missionId),expectedVersion:version,idempotencyKey:key,action,reason:typeof reason==="string"?reason:null});
}
const same=(a:Attempt,b:Attempt)=>JSON.stringify(a)===JSON.stringify(b);
export function indexedBoStaffMissionJournal(actorId:string,factory:IDBFactory=indexedDB):Journal{
 id(actorId);
 const validate=(v:unknown)=>{const a=parse(v);if(a.actorId!==actorId)return fail();return a;};
 async function tx<T>(mode:IDBTransactionMode,visit:(stored:unknown,store:IDBObjectStore)=>T):Promise<T>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const r=factory.open("pino-bo-staff-mission-attempt-v1",1);let blocked=false;
   r.onupgradeneeded=()=>r.result.createObjectStore("attempts");
   r.onerror=()=>reject(r.error);r.onblocked=()=>{blocked=true;reject(Error("Staff Mission journal blocked"));};
   r.onsuccess=()=>{if(blocked)r.result.close();else resolve(r.result);};
  });
  try{return await new Promise<T>((resolve,reject)=>{
   const t=db.transaction("attempts",mode,{durability:"strict"}),store=t.objectStore("attempts");
   let value:T,ready=false;
   t.onabort=()=>reject(t.error??Error("Journal aborted"));t.onerror=()=>reject(t.error??Error("Journal error"));
   t.oncomplete=()=>{if(ready)resolve(value);else reject(Error("Journal incomplete"));};
   const r=store.get(actorId);r.onsuccess=()=>{try{value=visit(r.result,store);ready=true;}catch(e){t.abort();reject(e);}};
  });}finally{db.close();}
 }
 return {read:()=>tx("readonly",v=>v===undefined?null:validate(v)),
  reserve:a=>tx("readwrite",(v,s)=>{const checked=validate(a);if(v!==undefined){validate(v);return false;}s.add(checked,actorId);return true;}),
  complete:a=>tx("readwrite",(v,s)=>{if(v===undefined||!same(validate(v),validate(a)))return fail();s.delete(actorId);})};
}
export function createBoStaffMissionActionController(input:Scope,ports:{verify:()=>Promise<Proof>;journal:Journal;fetcher:typeof fetch}){
 const scope=Object.freeze({actorId:id(input.actorId),centerId:id(input.centerId)});
 const execute=createStaffMissionCommandCandidate(ports.fetcher);
 let flight=false;
 const scoped=(v:unknown)=>{const a=parse(v);if(a.actorId!==scope.actorId||a.centerId!==scope.centerId)return fail();return a;};
 async function guard(signal:AbortSignal,action?:Action){
  signal.throwIfAborted();const p=await ports.verify();signal.throwIfAborted();
  if(p.actorId!==scope.actorId||p.centerId!==scope.centerId||!p.authorize("team.bo.access")||!p.authorize("staff.mission_assignment.view")||(action&&!p.authorize(permission(action))))return fail();
  return p;
 }
 async function pending(signal:AbortSignal){
  await guard(signal);const v=await ports.journal.read();await guard(signal);
  // Cross-Center attempts are intentionally retained and cannot be replayed here.
  return v===null?null:scoped(v);
 }
 async function run(a:Attempt,fresh:boolean,signal:AbortSignal):Promise<StaffMissionOutcome>{
  if(flight)return fail();flight=true;
  try{
   const checked=scoped(a);await guard(signal,checked.action);
   if(fresh&&!await ports.journal.reserve(checked))return fail();
   const stored=await pending(signal);if(!stored||!same(stored,checked))return fail();
   await guard(signal,checked.action);
   const {centerId,assignmentId,expectedVersion,idempotencyKey}=checked;
   const result=await execute(checked.action==="COMPLETE"?{action:"COMPLETE",centerId,assignmentId,expectedVersion,idempotencyKey}:{action:"REOPEN",centerId,assignmentId,expectedVersion,idempotencyKey,reason:checked.reason!},signal);
   // Denial/conflict/transport ambiguity never silently erase the exact pending attempt.
   if(result.state!=="verified")return result;
   await guard(signal,checked.action);
   if(result.assignment.staffMemberId!==checked.staffMemberId||result.assignment.missionId!==checked.missionId)return fail();
   await ports.journal.complete(checked);return result;
  }finally{flight=false;}
 }
 async function start(action:Action,row:StaffMissionAssignment,reason:string|null,nonce:string,signal:AbortSignal){
  const proof=await guard(signal,action);const a=parseStaffMissionAssignment(row);
  if(!staffMissionActionAllowed(proof,action,a))return fail();
  return run(scoped({...scope,assignmentId:a.id,staffMemberId:a.staffMemberId,missionId:a.missionId,expectedVersion:a.version,idempotencyKey:"bo-staff-mission-v1:"+id(nonce),action,reason:action==="REOPEN"?reason?.trim():reason}),true,signal);
 }
 return Object.freeze({pending,start,reconcile:async(a:unknown,signal:AbortSignal)=>run(scoped(a),false,signal)});
}
