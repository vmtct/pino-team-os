import {workforceApi,type TimekeepingSession,type StaffDutyBoard,type WorkforceContext} from "./workforce-api";
import {closeoutGuidanceState} from "./wfm-duty-closeout-ui";
type Scope=Pick<TimekeepingSession,"id"|"centerId"|"assignmentId"|"workDate">;
type Dependencies={context:()=>Promise<WorkforceContext>;current:()=>Promise<TimekeepingSession|null>;board:()=>Promise<StaffDutyBoard>;close:(sessionId:string,key:string)=>Promise<TimekeepingSession>;history:()=>Promise<TimekeepingSession[]>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function shiftCheckoutDependencies(scope:Scope,send:typeof fetch=fetch):Dependencies{
 return {context:async()=>(await workforceApi.context()).data,current:async()=>(await workforceApi.currentTimekeeping(scope.centerId)).data,board:async()=>(await workforceApi.dutyBoard({centerId:scope.centerId,workDate:scope.workDate,action:"CHECK_OUT"})).data,history:async()=>(await workforceApi.history({centerId:scope.centerId,startDate:scope.workDate,endDate:scope.workDate})).data,close:async(expectedSessionId,key)=>{
 const response=await send("/api/workforce/timekeeping/check-out",{method:"POST",cache:"no-store",credentials:"same-origin",headers:{"content-type":"application/json","idempotency-key":key},body:JSON.stringify({expectedSessionId})});
 if(!response.ok)throw Error("Checkout receipt unavailable");
 const payload=await response.json() as {data?:TimekeepingSession};if(!payload.data)throw Error("Checkout receipt missing");return payload.data;
 }};
}
export class ShiftCheckoutAttempt{
 private running:Promise<TimekeepingSession>|null=null;
 private sent=false;
 private receipt:TimekeepingSession|null=null;
 constructor(private readonly scope:Scope,private readonly key:string,private readonly deps:Dependencies){
  if(!uuid.test(scope.id)||!uuid.test(scope.centerId)||!/^\d{4}-\d{2}-\d{2}$/.test(scope.workDate)||! /^[A-Za-z0-9_-]{16,128}$/.test(key))throw Error("Invalid checkout scope");
 }
 get mayHaveSent(){return this.sent;}
 private matches(row:TimekeepingSession|null|undefined){return !!row&&row.id===this.scope.id&&row.centerId===this.scope.centerId&&row.assignmentId===this.scope.assignmentId&&row.workDate===this.scope.workDate;}
 private closed(row:TimekeepingSession|null|undefined):row is TimekeepingSession{return !!row&&this.matches(row)&&row.status==="CLOSED"&&typeof row.checkOutAt==="string"&&Number.isFinite(Date.parse(row.checkInAt))&&Date.parse(row.checkOutAt)>Date.parse(row.checkInAt);}
 private async ready(){
  const context=await this.deps.context();
  if(!context.staffMemberId||context.founderMode||!context.centers.some(c=>c.id===this.scope.centerId))throw Error("Staff scope unavailable");
  const current=await this.deps.current();
  if(!this.matches(current)||current?.status!=="OPEN")throw Error("Current session changed");
  const board=await this.deps.board();
  if(board.staffMemberId!==context.staffMemberId||board.centerId!==this.scope.centerId||board.workDate!==this.scope.workDate||board.gate.action!=="CHECK_OUT"||(board.gate.timekeepingSessionId!=null&&board.gate.timekeepingSessionId!==this.scope.id))throw Error("Duty scope mismatch");
  const exception=board.checkoutException;
  if(exception&&(exception.timekeepingSessionId!==this.scope.id||exception.staffMemberId!==context.staffMemberId||exception.centerId!==this.scope.centerId))throw Error("Exception scope mismatch");
  const guidance=closeoutGuidanceState(board);
  if(!guidance.ready||(!board.gate.allowed&&!guidance.approvedException))throw Error("Checkout duties unresolved");
  const fresh=await this.deps.current();if(!this.matches(fresh)||fresh?.status!=="OPEN")throw Error("Current session changed");
 }
 submit():Promise<TimekeepingSession>{if(this.running)return this.running;this.running=this.execute().finally(()=>{this.running=null});return this.running;}
 private async execute(){
  if(!this.sent){await this.ready();this.sent=true;}
  else if(!this.receipt){const context=await this.deps.context();if(!context.staffMemberId||context.founderMode||!context.centers.some(c=>c.id===this.scope.centerId))throw Error("Staff scope unavailable");const current=await this.deps.current();if(this.matches(current)&&current?.status==="OPEN")await this.ready();}
  if(!this.receipt){const row=await this.deps.close(this.scope.id,this.key);if(!this.closed(row))throw Error("Checkout receipt mismatch");this.receipt=row;}
  const rows=await this.deps.history();const exact=rows.filter(row=>this.closed(row)&&row.checkInAt===this.receipt?.checkInAt&&row.checkOutAt===this.receipt?.checkOutAt);
  if(exact.length!==1)throw Error("Closed session readback unavailable");
  return exact[0]!;
 }
}
