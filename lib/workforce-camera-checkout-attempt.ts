import {ShiftCheckoutAttempt,shiftCheckoutDependencies} from "./workforce-shift-checkout";
import {cameraEvidenceDependencies} from "./workforce-camera-checkin-client";
import {readCameraPhotoState,type PhotoState} from "./workforce-camera-recapture";
import type {CameraChoice,CameraCheckinDependencies,CameraMissingReason} from "./workforce-camera-checkin-attempt";
import type {TimekeepingSession} from "./workforce-api";

type EvidenceDeps=Pick<CameraCheckinDependencies,"upload"|"missing">&{status:(sessionId:string)=>Promise<PhotoState>};
type Keys={clock:string;upload:string;missing:string};
export type CameraCheckoutResult={closed:TimekeepingSession;status:"BOUND"|"MISSING_EVIDENCE"|"DELETED"|"AUDIT_PENDING";reason:string|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const keyPattern=/^[A-Za-z0-9_-]{16,128}$/;

/** Camera selection precedes confirmation; only the existing duty-gated clock attempt may close the session. */
export class CameraCheckoutAttempt{
 private readonly choice:CameraChoice;
 private readonly scope:TimekeepingSession;
 private readonly keys:Keys;
 private closed:TimekeepingSession|null=null;
 private running:Promise<CameraCheckoutResult>|null=null;
 private done:CameraCheckoutResult|null=null;
 constructor(session:TimekeepingSession,choice:CameraChoice,keys:Keys,
  private readonly clock:Pick<ShiftCheckoutAttempt,"submit"|"mayHaveSent">=new ShiftCheckoutAttempt(session,keys.clock,shiftCheckoutDependencies(session)),
  private readonly evidence:EvidenceDeps={...cameraEvidenceDependencies("CHECK_OUT"),status:id=>readCameraPhotoState(id,fetch,"CHECK_OUT")}){
  if(!uuid.test(session.id)||!uuid.test(session.centerId)||session.status!=="OPEN"||session.checkOutAt!==null||!Number.isFinite(Date.parse(session.checkInAt))||
   !Object.values(keys).every(key=>keyPattern.test(key))||new Set(Object.values(keys)).size!==3)throw Error("Invalid camera checkout attempt");
  if(choice.kind==="photo"&&(choice.bytes.byteLength<128||choice.bytes.byteLength>358400||!["image/jpeg","image/webp"].includes(choice.mimeType)))throw Error("Invalid captured bytes");
  if(choice.kind==="fallback"&&!["CAMERA_DENIED","CAMERA_UNAVAILABLE","CAPTURE_CANCELLED"].includes(choice.reason))throw Error("Invalid camera fallback");
  this.scope={...session};this.keys={...keys};
  this.choice=choice.kind==="photo"?{...choice,bytes:choice.bytes.slice(0)}:{...choice};
 }
 get mayHaveSent(){return this.clock.mayHaveSent;}
 submit():Promise<CameraCheckoutResult>{
  if(this.running)return this.running;
  if(this.done&&(this.done.status==="BOUND"||this.done.status==="DELETED"||(this.done.status==="MISSING_EVIDENCE"&&this.choice.kind==="fallback")))return Promise.resolve(this.done);
  this.running=this.execute().finally(()=>{this.running=null});return this.running;
 }
 private async read(){
  const state=await this.evidence.status(this.scope.id);
  if(state.sessionId!==this.scope.id||!["BOUND","MISSING_EVIDENCE","DELETED"].includes(state.photoEvidenceStatus)||
   (state.photoEvidenceStatus==="MISSING_EVIDENCE")!==(typeof state.missingReason==="string"&&state.missingReason.length>0))throw Error("Checkout evidence scope mismatch");
  return state;
 }
 private result(status:CameraCheckoutResult["status"],reason:string|null){return this.done={closed:this.closed!,status,reason};}
 private terminal(state:PhotoState){return state.photoEvidenceStatus==="MISSING_EVIDENCE"?null:this.result(state.photoEvidenceStatus,null);}
 private async execute():Promise<CameraCheckoutResult>{
  if(!this.closed){
   const row=await this.clock.submit();
   if(row.id!==this.scope.id||row.centerId!==this.scope.centerId||row.assignmentId!==this.scope.assignmentId||row.workDate!==this.scope.workDate||
    row.status!=="CLOSED"||row.checkInAt!==this.scope.checkInAt||!row.checkOutAt||!(Date.parse(row.checkOutAt)>Date.parse(row.checkInAt)))throw Error("Checkout receipt scope mismatch");
   this.closed={...row};
  }
  let initial:PhotoState;
  try{initial=await this.read();}catch{return this.result("AUDIT_PENDING",null);}
  const prior=this.terminal(initial);if(prior)return prior;
  let reason:CameraMissingReason;
  if(this.choice.kind==="photo"){
   let confirmed=false;
   try{const receipt=await this.evidence.upload(this.scope.id,this.choice,this.keys.upload);confirmed=receipt.sessionId===this.scope.id&&receipt.status==="BOUND";}catch{/* read back ambiguous receipt */}
   let state:PhotoState;
   try{state=await this.read();}catch{return this.result("AUDIT_PENDING",null);}
   const reconciled=this.terminal(state);if(reconciled)return reconciled;
   if(confirmed)return this.result("AUDIT_PENDING",null);
   reason="UPLOAD_FAILED";
  }else reason=this.choice.reason;
  let acknowledged=false;
  try{const receipt=await this.evidence.missing(this.scope.id,reason,this.keys.missing);acknowledged=receipt.sessionId===this.scope.id&&["BOUND","MISSING_EVIDENCE"].includes(receipt.status);}catch{/* read back same audit */}
  let state:PhotoState;
  try{state=await this.read();}catch{return this.result("AUDIT_PENDING",reason);}
  const reconciled=this.terminal(state);if(reconciled)return reconciled;
  return this.result(acknowledged&&state.missingReason===reason?"MISSING_EVIDENCE":"AUDIT_PENDING",reason);
 }
}
