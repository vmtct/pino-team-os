// PAP-946: local durable command custody, not an authorization boundary.
// One pending attempt per verified actor across Centers; no auto retry or clear.
import type {createStaffTrainingMissionCommandCandidate} from "./tos-staff-training-mission-command-candidate";
import type {StaffTrainingAssignment} from "./tos-staff-training-mission-contract-candidate";
type Command=ReturnType<typeof createStaffTrainingMissionCommandCandidate>;
type Attempt=ReturnType<Command["prepareRegister"]>;
type Journal={read:()=>Promise<unknown>;reserve:(attempt:Attempt)=>Promise<boolean>;complete:(attempt:Attempt)=>Promise<void>};
const fail=():never=>{throw Error("STAFF_TRAINING_JOURNAL_UNRECONCILED");};
const same=(a:Attempt,b:Attempt)=>JSON.stringify(a)===JSON.stringify(b);
export function indexedStaffTrainingJournal(actorId:string,command:Command,factory:IDBFactory=indexedDB):Journal{
 if(!/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(actorId))return fail();
 const validate=(a:unknown)=>{const checked=command.parseAttempt(a as Attempt);if(checked.actorId!==actorId)return fail();return checked;};
 async function transaction<T>(mode:IDBTransactionMode,visit:(stored:unknown,store:IDBObjectStore)=>T):Promise<T>{
  const db=await new Promise<IDBDatabase>((resolve,reject)=>{
   const r=factory.open("pino-staff-training-attempt-v1",1);let blocked=false;
   r.onupgradeneeded=()=>r.result.createObjectStore("attempts");
   r.onerror=()=>reject(r.error??Error("Training journal unavailable"));
   r.onblocked=()=>{blocked=true;reject(Error("Training journal blocked"));};
   r.onsuccess=()=>{if(blocked)r.result.close();else resolve(r.result);};
  });
  try{return await new Promise<T>((resolve,reject)=>{
   const tx=db.transaction("attempts",mode,{durability:"strict"}),store=tx.objectStore("attempts");
   let value:T,ready=false;
   tx.onabort=()=>reject(tx.error??Error("Training journal aborted"));
   tx.onerror=()=>reject(tx.error??Error("Training journal failed"));
   tx.oncomplete=()=>{if(ready)resolve(value);else reject(Error("Training journal incomplete"));};
   const r=store.get(actorId);
   r.onsuccess=()=>{try{value=visit(r.result,store);ready=true;}catch(e){try{tx.abort();}catch{/* terminal */}reject(e);}};
  });}finally{db.close();}
 }
 return {
  read:()=>transaction("readonly",stored=>stored===undefined?null:validate(stored)),
  reserve:attempt=>transaction("readwrite",(stored,store)=>{
   const a=validate(attempt);
   if(stored!==undefined){validate(stored);return false;}
   store.add(a,actorId);return true;
  }),
  complete:attempt=>transaction("readwrite",(stored,store)=>{
   if(stored===undefined||!same(validate(stored),validate(attempt)))return fail();
   store.delete(actorId);
  })
 };
}
export function composeStaffTrainingJournalCandidate(command:Command,journal:Journal,verify:()=>Promise<void>){
 let flight=false;
 const guard=async(signal:AbortSignal)=>{signal.throwIfAborted();await verify();signal.throwIfAborted();};
 async function read(signal:AbortSignal){
  await guard(signal);const raw=await journal.read();await guard(signal);
  return raw===null?null:command.parseAttempt(raw as Attempt);
 }
 async function run(a:Attempt,signal:AbortSignal,fresh:boolean){
  if(flight)return fail();flight=true;
  try{
   const checked=command.parseAttempt(a);await guard(signal);
   if(fresh){if(!await journal.reserve(checked))return fail();}
   const stored=await read(signal);
   if(stored===null||!same(stored,checked))return fail();
   const result=await command.execute(checked,signal);
   await guard(signal);await journal.complete(result.attempt);await guard(signal);
   return result;
  }finally{flight=false;}
 }
 return Object.freeze({
  read,
  register:(missionId:string,nonce:string,signal:AbortSignal)=>run(command.prepareRegister(missionId,nonce),signal,true),
  cancel:(row:StaffTrainingAssignment,nonce:string,signal:AbortSignal)=>run(command.prepareCancel(row,nonce),signal,true),
  reconcile:(attempt:Attempt,signal:AbortSignal)=>run(attempt,signal,false)
 });
}
