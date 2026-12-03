import type {CameraCheckinDependencies,CameraChoice} from "./workforce-camera-checkin-attempt";
import type {TimekeepingSession} from "./workforce-api";
import type {CameraEvidencePhase} from "./workforce-camera-checkin-client";
type Photo=Extract<CameraChoice,{kind:"photo"}>;
export type PhotoState={sessionId:string;photoEvidenceStatus:"MISSING_EVIDENCE"|"BOUND"|"DELETED";missingReason:string|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export async function readCameraPhotoState(sessionId:string,send:typeof fetch=fetch,phase?:CameraEvidencePhase):Promise<PhotoState>{
 if(!uuid.test(sessionId))throw Error("Invalid session");
 if(phase!==undefined&&phase!=="CHECK_IN"&&phase!=="CHECK_OUT")throw Error("Invalid camera evidence phase");
 const response=await send("/api/workforce/timekeeping/photo/status?"+new URLSearchParams({sessionId,...(phase===undefined?{}:{phase})}).toString(),{method:"GET",credentials:"same-origin",cache:"no-store"});
 if(!response.ok)throw Error("Evidence status unavailable");
 const payload:unknown=await response.json();
 if(!payload||typeof payload!=="object"||!("data" in payload)||!payload.data||typeof payload.data!=="object")throw Error("Evidence status missing");
 const row=payload.data;
 if(!("sessionId" in row)||row.sessionId!==sessionId||!("photoEvidenceStatus" in row)||!(row.photoEvidenceStatus==="MISSING_EVIDENCE"||row.photoEvidenceStatus==="BOUND"||row.photoEvidenceStatus==="DELETED")||!("missingReason" in row)||!(row.missingReason===null||typeof row.missingReason==="string"))throw Error("Evidence status mismatch");
 if((row.photoEvidenceStatus==="MISSING_EVIDENCE")!==(typeof row.missingReason==="string"&&row.missingReason.length>0))throw Error("Evidence reason mismatch");
 return {sessionId,photoEvidenceStatus:row.photoEvidenceStatus,missingReason:row.missingReason};
}
type RecoveryScope=Pick<TimekeepingSession,"id"|"centerId"|"assignmentId"|"workDate">;
type RecoveryDeps=Pick<CameraCheckinDependencies,"upload"|"missing">&{current:()=>Promise<TimekeepingSession|null>;status:(sessionId:string)=>Promise<PhotoState>};
export type RecaptureResult={state:PhotoState;outcome:"BOUND"|"DELETED"|"MISSING_EVIDENCE"|"AUDIT_PENDING"};
/** Evidence-only recovery for an existing, currently open Staff session. Never invokes check-in. */
export class CameraRecapture{
 private readonly photo:Photo;
 private running:Promise<RecaptureResult>|null=null;
 private sent=false;
 get mayHaveSent(){return this.sent;}
 constructor(private readonly scope:RecoveryScope,photo:Photo,private readonly keys:{upload:string;missing:string},private readonly deps:RecoveryDeps){
  if(!uuid.test(scope.id)||!uuid.test(scope.centerId)||!scope.assignmentId||!uuid.test(scope.assignmentId)||!/^\d{4}-\d{2}-\d{2}$/.test(scope.workDate))throw Error("Invalid recovery scope");
  if(photo.bytes.byteLength<128||photo.bytes.byteLength>358400||!["image/jpeg","image/webp"].includes(photo.mimeType)||!Object.values(keys).every(k=>/^[A-Za-z0-9_-]{16,128}$/.test(k))||keys.upload===keys.missing)throw Error("Invalid photo or keys");
  this.photo={...photo,bytes:photo.bytes.slice(0)};
 }
 submit():Promise<RecaptureResult>{if(this.running)return this.running;this.running=this.execute().finally(()=>{this.running=null});return this.running;}
 private async verifyCurrent(){const c=await this.deps.current();if(!c||c.id!==this.scope.id||c.centerId!==this.scope.centerId||c.assignmentId!==this.scope.assignmentId||c.workDate!==this.scope.workDate||c.status!=="OPEN")throw Error("Current session changed");}
 private async read(){const s=await this.deps.status(this.scope.id);if(s.sessionId!==this.scope.id||!["MISSING_EVIDENCE","BOUND","DELETED"].includes(s.photoEvidenceStatus))throw Error("Evidence scope mismatch");return s;}
 private async execute():Promise<RecaptureResult>{
  if(this.sent){const prior=await this.read();if(prior.photoEvidenceStatus!=="MISSING_EVIDENCE")return {state:prior,outcome:prior.photoEvidenceStatus};}
  await this.verifyCurrent();
  const initial=await this.read();
  if(initial.photoEvidenceStatus!=="MISSING_EVIDENCE")return {state:initial,outcome:initial.photoEvidenceStatus};
  await this.verifyCurrent();
  let failed=false;
  this.sent=true;
  try{const result=await this.deps.upload(this.scope.id,this.photo,this.keys.upload);if(result.sessionId!==this.scope.id||result.status!=="BOUND")throw Error("Upload receipt mismatch");}catch{failed=true;}
  let state=await this.read();
  if(state.photoEvidenceStatus!=="MISSING_EVIDENCE")return {state,outcome:state.photoEvidenceStatus};
  if(!failed)return {state,outcome:"AUDIT_PENDING"};
  await this.verifyCurrent();
  let audited=false;
  try{const r=await this.deps.missing(this.scope.id,"UPLOAD_FAILED",this.keys.missing);audited=r.sessionId===this.scope.id&&(r.status==="BOUND"||r.status==="MISSING_EVIDENCE");}catch{/* no confirmed audit */}
  state=await this.read();
  return {state,outcome:state.photoEvidenceStatus!=="MISSING_EVIDENCE"?state.photoEvidenceStatus:audited&&state.missingReason==="UPLOAD_FAILED"?"MISSING_EVIDENCE":"AUDIT_PENDING"};
 }
}
