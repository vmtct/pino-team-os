/** PAP-2425 / PAP-847: source-aware action and History admission for native Missions.
 * Source discrimination must come from a fresh bound adapter detail, not a UI row or URL.
 * No host admission, new ACL, synthetic combined grant, or automatic dispatch.
 */
import {reopenBoMissionCompletion} from "@/lib/bo-mission-completion-client";
import {adapterError,type SurfaceSession} from "@/lib/workspace-adapters/session";
import {createStaffMissionReadClient} from "@/lib/staff-mission-read-client-candidate";
import {createBoStaffMissionActionController,indexedBoStaffMissionJournal,staffMissionActionAllowed} from "./staff-assignment-action-candidate";
import type {bindMixedMissionCandidate} from "./assignment-mixed-adapter-candidate";
type Adapter=Awaited<ReturnType<typeof bindMixedMissionCandidate>>;
type Action="COMPLETE"|"REOPEN";
type Journal=ReturnType<typeof indexedBoStaffMissionJournal>;
export function bindMixedMissionActions(session:SurfaceSession,adapter:Adapter,journal:Journal=indexedBoStaffMissionJournal(adapter.userId)){
 if(session.scope.surface!=="BO"||adapter.scope.surface!=="BO"||session.scope.centerId!==adapter.scope.centerId||adapter.context!==session.context)throw adapterError(403);
 const actorId=adapter.userId,centerId=session.scope.centerId;
 const verify=async(signal:AbortSignal)=>{
  signal.throwIfAborted();const p=await session.refresh(signal);signal.throwIfAborted();
  if(p.userId!==actorId||!p.permissionKeys.includes("team.bo.access"))throw adapterError(403);
  return {actorId,centerId,authorize:(k:string)=>p.permissionKeys.includes(k)};
 };
 const reader=createStaffMissionReadClient(session.transport);
 // Controller needs a fresh proof for the exact in-flight AbortSignal.
 // A separate per-attempt controller shares the durable actor journal.
 const controller=(signal:AbortSignal)=>createBoStaffMissionActionController({actorId,centerId},{verify:()=>verify(signal),journal,fetcher:session.transport});
 async function detail(id:string,signal:AbortSignal){
  await verify(signal);const row=await adapter.detail(id,signal);const p=await verify(signal);
  if(!row||row.centerId!==centerId||row.row.id!==id)throw adapterError(404);
  if(row.row.subjectKind==="Student"&&p.authorize("student.mission_assignment.view"))return {kind:"Student" as const,row,proof:p};
  if(row.row.subjectKind==="Staff"&&p.authorize("staff.mission_assignment.view"))return {kind:"Staff" as const,row,proof:p};
  throw adapterError(403);
 }
 async function staffDetail(id:string,signal:AbortSignal){
  const target=await detail(id,signal);if(target.kind!=="Staff")throw adapterError(403);
  const {assignment}=await reader.boDetail(centerId,id,signal);
  const proof=await verify(signal);
  if(assignment.id!==id||String(assignment.version)!==target.row.version||!proof.authorize("staff.mission_assignment.view"))throw adapterError(409);
  return {assignment,proof};
 }
 let flight=false;
 async function exclusive<T>(run:()=>Promise<T>){if(flight)throw adapterError(409);flight=true;try{return await run();}finally{flight=false;}}
 return Object.freeze({
  async inspect(id:string,signal:AbortSignal){
   const target=await detail(id,signal);
   if(target.kind==="Student")return {kind:"Student" as const,diary:true,history:"student" as const,studentReopen:target.row.row.executionStatus==="Hoàn tất"&&target.proof.authorize("student.mission_assignment.manage"),staffComplete:false,staffReopen:false};
   const {assignment,proof}=await staffDetail(id,signal);
   return {kind:"Staff" as const,diary:false,history:"unavailable" as const,studentReopen:false,staffComplete:staffMissionActionAllowed(proof,"COMPLETE",assignment),staffReopen:staffMissionActionAllowed(proof,"REOPEN",assignment)};
  },
  pending:(signal:AbortSignal)=>controller(signal).pending(signal),
  async journalState(signal:AbortSignal){
   await verify(signal);const stored=await journal.read(),p=await verify(signal);
   if(stored===null)return {blocked:false,pending:null};
   if(!p.authorize("staff.mission_assignment.view"))return {blocked:true,pending:null};
   try{return {blocked:true,pending:await controller(signal).pending(signal)};}catch{return {blocked:true,pending:null};}
  },
  async prepare(id:string,signal:AbortSignal){
   const target=await detail(id,signal);
   if(target.kind==="Student")return {kind:"Student" as const,id,version:target.row.row.executionVersion??0,name:target.row.row.name??"",subject:target.row.row.student??"",complete:false,reopen:target.row.row.executionStatus==="Hoàn tất"&&target.proof.authorize("student.mission_assignment.manage")};
   const {assignment,proof}=await staffDetail(id,signal);
   return {kind:"Staff" as const,id,version:assignment.version,name:assignment.missionName,subject:assignment.staffDisplayLabel??"—",complete:staffMissionActionAllowed(proof,"COMPLETE",assignment),reopen:staffMissionActionAllowed(proof,"REOPEN",assignment)};
  },
  studentReopen:(id:string,expectedVersion:number,reason:string,nonce:string,signal:AbortSignal)=>exclusive(async()=>{
   const target=await detail(id,signal);
   if(target.kind!=="Student"||!target.proof.authorize("student.mission_assignment.manage")||target.row.row.executionStatus!=="Hoàn tất"||target.row.row.executionVersion!==expectedVersion||await journal.read()!==null)throw adapterError(409);
   const p=await verify(signal);if(!p.authorize("student.mission_assignment.view")||!p.authorize("student.mission_assignment.manage"))throw adapterError(403);
   const outcome=await reopenBoMissionCompletion({centerId,assignmentId:id,expectedVersion,reason,idempotencyKey:"pap1210-bo-reopen-"+nonce},session.transport,signal);
   if(outcome.state==="verified"){
    try{const final=await verify(signal);if(outcome.event.actorUserId!==actorId||!final.authorize("student.mission_assignment.view")||!final.authorize("student.mission_assignment.manage"))return {state:"unverified" as const,message:"Actor or grant mismatch"};}catch{return {state:"unverified" as const,message:"Actor or grant unverified"};}
   }
   return outcome;
  }),
  start:(id:string,action:Action,reason:string|null,nonce:string,signal:AbortSignal,expectedVersion?:number)=>exclusive(async()=>{
   const {assignment,proof}=await staffDetail(id,signal);
   if(expectedVersion!==undefined&&assignment.version!==expectedVersion)throw adapterError(409);
   if(!staffMissionActionAllowed(proof,action,assignment))throw adapterError(403);
   return controller(signal).start(action,assignment,reason,nonce,signal);
  }),
  reconcile:(signal:AbortSignal,expected?:{assignmentId:string;idempotencyKey:string})=>exclusive(async()=>{
   const c=controller(signal),pending=await c.pending(signal);
   if(!pending||(expected&&(pending.assignmentId!==expected.assignmentId||pending.idempotencyKey!==expected.idempotencyKey)))throw adapterError(409);
   // Replay exact stored key/version, never substitute current CAS or switch subject.
   const {assignment}=await staffDetail(pending.assignmentId,signal);
   if(assignment.staffMemberId!==pending.staffMemberId||assignment.missionId!==pending.missionId)throw adapterError(409);
   return c.reconcile(pending,signal);
  }),
 });
}
