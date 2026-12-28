import type {TosActionIntent} from "./tos-action-intent";

export type TosAuditScope={actorId:string;centerId:string};
type Store=Pick<Storage,"getItem"|"setItem"|"removeItem"|"key"|"length">;
type Send=(scope:TosAuditScope,events:readonly TosActionIntent[])=>Promise<readonly string[]>;
const limit=500, batchSize=25;
const actions=new Set(["STAFF_CHECK_IN","STAFF_CHECK_OUT","LEARNER_CHECK_IN","GUEST_CHECK_IN","GUEST_CHECK_OUT","GUEST_RECONCILE","CHECKLIST_REMOVE_PHOTO","CHECKLIST_CORRECT","CLASS_CLOSE","CLASS_OPEN","CHECKLIST_CANCEL","MISSION_ADD","MISSION_ADD_NEXT","MISSION_SWAP","LESSON_OPEN"]);
const reasons=new Set(["TIMEKEEPING_UNAVAILABLE","ACTION_PENDING","CHECKOUT_NOT_VERIFIED","SHIFT_READBACK_REQUIRED","ASSIGNMENT_AMBIGUOUS","NO_ACTIVE_ASSIGNMENT","CHECKIN_NOT_VERIFIED","ACTION_UNAVAILABLE","LEARNER_LOADING","CENTER_UNAVAILABLE","GUEST_RECOVERY_SCOPE_INVALID","GUEST_LOADING","GUEST_RECONCILIATION_REQUIRED","CHECKLIST_NOT_ADMITTED","EVIDENCE_TOO_LARGE","EVIDENCE_PENDING","EVIDENCE_INVALID","CHECKLIST_INCOMPLETE","MISSION_READ_ONLY","MISSION_PATH_REQUIRED","MISSION_LOADING","MISSION_UNAVAILABLE","LEARNER_REQUIRED","LESSON_UNAVAILABLE"]);
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-4[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
function valid(value:unknown):value is TosActionIntent {
 if(!value||typeof value!=="object")return false;
 const e=value as TosActionIntent;
 return typeof e.id==="string"&&uuid.test(e.id)&&typeof e.action==="string"&&actions.has(e.action)&&typeof e.at==="string"&&Number.isFinite(Date.parse(e.at))&&new Date(e.at).toISOString()===e.at&&(e.outcome==="PENDING"||e.outcome==="BLOCKED")&&(e.outcome==="PENDING"?e.reason===undefined:typeof e.reason==="string"&&reasons.has(e.reason))&&Object.keys(e).every(k=>["id","action","at","outcome","reason"].includes(k));
}
/** Actor + Center partitioned durable outbox. Per-event keys prevent cross-tab overwrite. */
export class TosAuditQueue {
 private events=new Map<string,TosActionIntent>();
 private unsaved=new Set<string>();
 private running=false;
 private stopped=false;
 private nextAt=0;
 private delay=1000;
 readonly key:string;
 constructor(private scope:TosAuditScope,private storage:Store|null,private send:Send,private now=Date.now){
  this.key="pino:tos:action-intents:v2:"+JSON.stringify([scope.actorId,scope.centerId])+":";
  this.restore();
 }
 get pending(){return this.events.size}
 private restore(){
  try{
   if(!this.storage)return;
   for(let i=0;i<this.storage.length;i++){
    const key=this.storage.key(i);
    if(!key?.startsWith(this.key))continue;
    let raw:unknown;try{raw=JSON.parse(this.storage.getItem(key)??"null")}catch{continue}
    if(valid(raw)&&key===this.key+raw.id&&!this.events.has(raw.id))this.events.set(raw.id,raw);
   }
  }catch{/* Retain memory on storage failure. */}
 }
 record(event:TosActionIntent):boolean{
  if(this.stopped||!valid(event))return false;
  const existing=this.events.get(event.id);
  if(existing)return JSON.stringify(existing)===JSON.stringify(event)&&!this.unsaved.has(event.id);
  if(this.events.size>=limit)return false;
  this.events.set(event.id,event);
  try{
   if(!this.storage)throw Error("AUDIT_STORAGE_UNAVAILABLE");
   this.storage.setItem(this.key+event.id,JSON.stringify(event));
   return true;
  }catch{
   this.unsaved.add(event.id);
   return false; // Business action still proceeds; audit durability is not claimed.
  }
 }
 async flush():Promise<void>{
  if(this.stopped||this.running||this.now()<this.nextAt)return;
  this.restore();
  if(!this.events.size)return;
  const batch=[...this.events.values()].slice(0,batchSize),ids=new Set(batch.map(e=>e.id));
  this.running=true;
  try{
   const receipt=await this.send(this.scope,batch);
   if(this.stopped)return;
   if(receipt.length!==ids.size||new Set(receipt).size!==ids.size||receipt.some(id=>!ids.has(id)))throw Error("AUDIT_RECEIPT_MISMATCH");
   for(const id of receipt){
    this.events.delete(id);this.unsaved.delete(id);
    try{this.storage?.removeItem(this.key+id)}catch{/* Exact replay is safe. */}
   }
   this.delay=1000;this.nextAt=0;
  }catch{if(!this.stopped){this.nextAt=this.now()+this.delay;this.delay=Math.min(this.delay*2,60000)}}
  finally{this.running=false}
 }
 stop(){this.stopped=true}
}
