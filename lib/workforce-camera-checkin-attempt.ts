export type CameraMissingReason="CAMERA_DENIED"|"CAMERA_UNAVAILABLE"|"CAPTURE_CANCELLED"|"UPLOAD_FAILED";
export type CameraChoice={kind:"photo";bytes:ArrayBuffer;mimeType:"image/jpeg"|"image/webp"}|{kind:"fallback";reason:Exclude<CameraMissingReason,"UPLOAD_FAILED">};
type ClockSession={id:string;centerId:string;assignmentId:string|null;status:"OPEN"|"CLOSED"};
type Receipt={sessionId:string;status:"BOUND"|"MISSING_EVIDENCE"};
export interface CameraCheckinDependencies {
 checkIn(centerId:string,assignmentId:string,clockKey:string):Promise<ClockSession>;
 upload(sessionId:string,photo:Extract<CameraChoice,{kind:"photo"}>,uploadKey:string):Promise<Receipt>;
 missing(sessionId:string,reason:CameraMissingReason,eventKey:string):Promise<Receipt>;
}
export type CameraCheckinResult={sessionId:string;status:"BOUND"|"MISSING_EVIDENCE"|"AUDIT_PENDING";reason:CameraMissingReason|null};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const key=/^[A-Za-z0-9_-]{16,128}$/;
/** One explicit in-memory Staff attempt. No direct clock writer or persistent photo cache. */
export class CameraCheckinAttempt {
 private session:ClockSession|null=null;
 private running:Promise<CameraCheckinResult>|null=null;
 private done:CameraCheckinResult|null=null;
 private readonly choice:CameraChoice;
 constructor(private readonly centerId:string,private readonly assignmentId:string,choice:CameraChoice,
  private readonly keys:{clock:string;upload:string;missing:string},private readonly deps:CameraCheckinDependencies){
  if(!uuid.test(centerId)||!uuid.test(assignmentId)||Object.values(keys).some(v=>!key.test(v))||new Set(Object.values(keys)).size!==3)throw Error("Invalid attempt scope or keys");
  if(choice.kind==="photo"&&(choice.bytes.byteLength<128||choice.bytes.byteLength>358400||!["image/jpeg","image/webp"].includes(choice.mimeType)))throw Error("Invalid captured bytes");
  this.choice=choice.kind==="photo"?{...choice,bytes:choice.bytes.slice(0)}:{...choice};
 }
 submit():Promise<CameraCheckinResult>{
  if(this.running)return this.running;
  if(this.done?.status==="BOUND"||(this.done?.status==="MISSING_EVIDENCE"&&this.choice.kind==="fallback"))return Promise.resolve(this.done);
  this.running=this.execute().finally(()=>{this.running=null});
  return this.running;
 }
 private async execute():Promise<CameraCheckinResult>{
  if(!this.session){
   const session=await this.deps.checkIn(this.centerId,this.assignmentId,this.keys.clock);
   if(!uuid.test(session.id)||session.centerId!==this.centerId||session.assignmentId!==this.assignmentId||session.status!=="OPEN")throw Error("Clock receipt scope mismatch");
   this.session=session;
  }
  const id=this.session.id;
  let reason:CameraMissingReason;
  if(this.choice.kind==="photo"){
   try {
    const receipt=await this.deps.upload(id,this.choice,this.keys.upload);
    if(receipt.sessionId!==id||receipt.status!=="BOUND")throw Error("Photo receipt not confirmed");
    return this.done={sessionId:id,status:"BOUND",reason:null};
   }catch{reason="UPLOAD_FAILED"}
  }else reason=this.choice.reason;
  try {
   const receipt=await this.deps.missing(id,reason,this.keys.missing);
   if(receipt.sessionId!==id)throw Error("Missing receipt scope mismatch");
   if(receipt.status==="BOUND")return this.done={sessionId:id,status:"BOUND",reason:null};
   if(receipt.status!=="MISSING_EVIDENCE")throw Error("Missing receipt not confirmed");
   return this.done={sessionId:id,status:"MISSING_EVIDENCE",reason};
  }catch{return this.done={sessionId:id,status:"AUDIT_PENDING",reason}}
 }
}
