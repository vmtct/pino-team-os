import {cameraEvidenceDependencies} from "./workforce-camera-checkin-client";
import {readCameraPhotoState,type PhotoState,type RecaptureResult} from "./workforce-camera-recapture";
import type {CameraChoice,CameraCheckinDependencies} from "./workforce-camera-checkin-attempt";
import {workforceApi,type TimekeepingSession} from "./workforce-api";
type Photo=Extract<CameraChoice,{kind:"photo"}>;
type Deps=Pick<CameraCheckinDependencies,"upload"|"missing">&{history:()=>Promise<TimekeepingSession[]>;status:(id:string)=>Promise<PhotoState>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const validDate=(value:string)=>/^\d{4}-\d{2}-\d{2}$/.test(value)&&Number.isFinite(Date.parse(value+"T00:00:00Z"))&&new Date(value+"T00:00:00Z").toISOString().slice(0,10)===value;
function closed(row:TimekeepingSession,centerId:string){
 return row.status==="CLOSED"&&row.centerId===centerId&&uuid.test(row.id)&&uuid.test(centerId)&&(row.assignmentId===null||uuid.test(row.assignmentId))&&validDate(row.workDate)&&typeof row.checkOutAt==="string"&&Number.isFinite(Date.parse(row.checkInAt))&&Date.parse(row.checkOutAt)>Date.parse(row.checkInAt);
}
/** No implicit choice between multiple sessions, no cross-Center rows, no duplicate IDs. */
export function selectCheckoutRecovery(rows:TimekeepingSession[]|null,centerId:string,selector:{workDate:string}|{id:string}):TimekeepingSession|null{
 if(!rows||!uuid.test(centerId)||new Set(rows.map(row=>row.id)).size!==rows.length)return null;
 const exact=rows.filter(row=>closed(row,centerId)&&("id" in selector?row.id===selector.id:row.workDate===selector.workDate));
 return exact.length===1?exact[0]!:null;
}
export function checkoutRecoveryDependencies(scope:TimekeepingSession,send:typeof fetch=fetch):Deps{
 return {...cameraEvidenceDependencies("CHECK_OUT",send),status:id=>readCameraPhotoState(id,send,"CHECK_OUT"),history:async()=>(await workforceApi.history({centerId:scope.centerId,startDate:scope.workDate,endDate:scope.workDate})).data};
}
/** Evidence-only recovery of an existing self-closed session; never invokes a clock writer. */
export class CameraCheckoutRecapture{
 private readonly scope:TimekeepingSession;
 private readonly photo:Photo;
 private readonly keys:{upload:string;missing:string};
 private running:Promise<RecaptureResult>|null=null;
 private sent=false;
 get mayHaveSent(){return this.sent;}
 constructor(scope:TimekeepingSession,photo:Photo,keys:{upload:string;missing:string},private readonly deps:Deps=checkoutRecoveryDependencies(scope)){
  if(!closed(scope,scope.centerId))throw Error("Invalid closed recovery scope");
  if(photo.kind!=="photo"||photo.bytes.byteLength<128||photo.bytes.byteLength>358400||!["image/jpeg","image/webp"].includes(photo.mimeType)||!Object.values(keys).every(k=>/^[A-Za-z0-9_-]{16,128}$/.test(k))||keys.upload===keys.missing)throw Error("Invalid photo or keys");
  this.scope={...scope};this.photo={...photo,bytes:photo.bytes.slice(0)};this.keys={...keys};
 }
 submit():Promise<RecaptureResult>{if(this.running)return this.running;this.running=this.execute().finally(()=>{this.running=null});return this.running;}
 private async verify(){
  const row=selectCheckoutRecovery(await this.deps.history(),this.scope.centerId,{id:this.scope.id});
  if(!row||row.assignmentId!==this.scope.assignmentId||row.workDate!==this.scope.workDate||row.checkInAt!==this.scope.checkInAt||row.checkOutAt!==this.scope.checkOutAt)throw Error("Closed session changed");
 }
 private async read(){
  const s=await this.deps.status(this.scope.id);
  if(s.sessionId!==this.scope.id||!["MISSING_EVIDENCE","BOUND","DELETED"].includes(s.photoEvidenceStatus)||(s.photoEvidenceStatus==="MISSING_EVIDENCE")!==(typeof s.missingReason==="string"&&s.missingReason.length>0))throw Error("Evidence scope mismatch");
  return s;
 }
 private async execute():Promise<RecaptureResult>{
  if(this.sent){const prior=await this.read();if(prior.photoEvidenceStatus!=="MISSING_EVIDENCE")return {state:prior,outcome:prior.photoEvidenceStatus};}
  await this.verify();
  const initial=await this.read();
  if(initial.photoEvidenceStatus!=="MISSING_EVIDENCE")return {state:initial,outcome:initial.photoEvidenceStatus};
  await this.verify();
  let failed=false;
  this.sent=true;
  try{const receipt=await this.deps.upload(this.scope.id,this.photo,this.keys.upload);if(receipt.sessionId!==this.scope.id||receipt.status!=="BOUND")throw Error("Upload receipt mismatch");}catch{failed=true;}
  let state=await this.read();
  if(state.photoEvidenceStatus!=="MISSING_EVIDENCE")return {state,outcome:state.photoEvidenceStatus};
  if(!failed)return {state,outcome:"AUDIT_PENDING"};
  await this.verify();
  let audited=false;
  try{const r=await this.deps.missing(this.scope.id,"UPLOAD_FAILED",this.keys.missing);audited=r.sessionId===this.scope.id&&(r.status==="BOUND"||r.status==="MISSING_EVIDENCE");}catch{/* no confirmed audit */}
  state=await this.read();
  return {state,outcome:state.photoEvidenceStatus!=="MISSING_EVIDENCE"?state.photoEvidenceStatus:audited&&state.missingReason==="UPLOAD_FAILED"?"MISSING_EVIDENCE":"AUDIT_PENDING"};
 }
}
