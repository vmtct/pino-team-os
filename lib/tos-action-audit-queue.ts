import type {TosActionIntent} from "./tos-action-intent";

export type TosAuditScope={actorId:string;centerId:string};
type Store=Pick<Storage,"getItem"|"setItem"|"removeItem">;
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
/** Tab-local, actor + Center partitioned outbox. Receipt removal requires exact acknowledgement. */
export class TosAuditQueue {
 private events:TosActionIntent[]=[];
 private running=false;
 private stopped=false;
 private nextAt=0;
 private delay=1000;
 readonly key:string;
 constructor(private scope:TosAuditScope,private storage:Store|null,private send:Send,private now=Date.now){
  this.key="pino:tos:action-intents:v1:"+JSON.stringify([scope.actorId,scope.centerId]);
  try{const raw:unknown=JSON.parse(storage?.getItem(this.key)??"[]");if(Array.isArray(raw)){const validEvents=raw.filter(valid);this.events=[...new Map(validEvents.map(e=>[e.id,e])).values()].slice(0,limit)}}catch{/* Memory fallback; no business command is interrupted. */}
 }
 get pending(){return this.events.length}
 record(event:TosActionIntent):boolean{
  if(this.stopped||!valid(event))return false;
  if(this.events.some(e=>e.id===event.id))return true;
  if(this.events.length>=limit)return false;
  this.events.push(event);this.persist();return true;
 }
 private persist(){try{if(this.events.length)this.storage?.setItem(this.key,JSON.stringify(this.events));else this.storage?.removeItem(this.key)}catch{/* Memory fallback. */}}
 async flush():Promise<void>{
  if(this.stopped||this.running||!this.events.length||this.now()<this.nextAt)return;
  const batch=this.events.slice(0,batchSize), ids=new Set(batch.map(e=>e.id));
  this.running=true;
  try{
   const receipt=await this.send(this.scope,batch);
   if(this.stopped)return;
   if(receipt.length!==ids.size||new Set(receipt).size!==ids.size||receipt.some(id=>!ids.has(id)))throw Error("AUDIT_RECEIPT_MISMATCH");
   this.events=this.events.filter(e=>!ids.has(e.id));this.persist();this.delay=1000;this.nextAt=0;
  }catch{if(!this.stopped){this.nextAt=this.now()+this.delay;this.delay=Math.min(this.delay*2,60000)}}
  finally{this.running=false}
 }
 stop(){this.stopped=true}
}
