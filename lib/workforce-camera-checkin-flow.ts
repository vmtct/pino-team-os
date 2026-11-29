import {CameraCheckinAttempt,type CameraChoice,type CameraCheckinDependencies,type CameraCheckinResult} from "./workforce-camera-checkin-attempt";
import {type CameraCheckinScope} from "./workforce-camera-checkin-readiness";
type Current={id:string;centerId:string;assignmentId:string|null;workDate:string;status:"OPEN"|"CLOSED"};
export type CameraFlowResult<T extends Current>={evidence:CameraCheckinResult;current:T|null};
export class CameraCheckinFlow<T extends Current>{
 private attempt:CameraCheckinAttempt|null=null;
 private running:Promise<CameraFlowResult<T>>|null=null;
 private result:CameraCheckinResult|null=null;
 private choice:CameraChoice|null=null;
 constructor(private scope:CameraCheckinScope,private readiness:(scope:CameraCheckinScope)=>Promise<void>,private deps:CameraCheckinDependencies,private readCurrent:()=>Promise<T|null>,private keys:{clock:string;upload:string;missing:string}){}
 get clockMayHaveBeenSent(){return this.attempt!==null;}
 submit(choice?:CameraChoice):Promise<CameraFlowResult<T>>{
  if(this.running)return this.running;
  if(!this.choice){if(!choice)return Promise.reject(Error("Explicit choice required"));this.choice=choice.kind==="photo"?{...choice,bytes:choice.bytes.slice(0)}:choice;}
  this.running=this.execute().finally(()=>{this.running=null});
  return this.running;
 }
 private async execute():Promise<CameraFlowResult<T>>{
  if(!this.attempt){await this.readiness(this.scope);this.attempt=new CameraCheckinAttempt(this.scope.centerId,this.scope.assignmentId,this.choice!,this.keys,this.deps);}
  this.result=await this.attempt.submit();
  let current:T|null=null;
  try{const row=await this.readCurrent();if(row?.id===this.result.sessionId&&row.centerId===this.scope.centerId&&row.assignmentId===this.scope.assignmentId&&row.workDate===this.scope.workDate&&row.status==="OPEN")current=row;}catch{/* receipt remains separate from unavailable readback */}
  return {evidence:this.result,current};
 }
}
