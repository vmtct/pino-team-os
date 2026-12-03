/** PAP-2425 / PAP-847. Feature-local read composition for the single Missions workspace.
 * Never invent an OR permission or route a Staff record through Student APIs.
 * Unmounted P2 candidate; caller must supply fresh authorized BO session proof.
 */
import type {ProviderRecord,SurfaceScope} from "@/lib/workspace-adapters/contracts";
import {assignmentProvider,assignmentQuery,assignmentFields} from "./schema";
import {staffMissionReadProvider,staffMissionQuery,staffMissionFields} from "./staff-assignment-provider-candidate";
type Student=ProviderRecord<typeof assignmentFields>;
type Staff=ProviderRecord<typeof staffMissionFields>;
type RecordView=Readonly<{kind:"Student";category:null;record:Student}|{kind:"Staff";category:"Staff Training";record:Staff}>;
type Proof=Readonly<{actorId:string;centerId:string;authorize:(key:string)=>boolean}>;
type ReadPort<R>={list:(signal:AbortSignal)=>Promise<{records:readonly R[];total:number}>;detail:(id:string,signal:AbortSignal)=>Promise<R|null>};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fail=():never=>{throw Error("MISSION_ASSIGNMENT_SOURCE_UNVERIFIED");};
export function composeMissionSources(scope:{actorId:string;centerId:string},ports:{verify:(signal:AbortSignal)=>Promise<Proof>;student:ReadPort<Student>;staff:ReadPort<Staff>}){
 if(!uuid.test(scope.actorId)||!uuid.test(scope.centerId))return fail();
 const guard=async(signal:AbortSignal)=>{
  signal.throwIfAborted();const p=await ports.verify(signal);signal.throwIfAborted();
  if(p.actorId!==scope.actorId||p.centerId!==scope.centerId||!p.authorize("team.bo.access"))return fail();
  const student=p.authorize("student.mission_assignment.view"),staff=p.authorize("staff.mission_assignment.view");
  if(!student&&!staff)return fail();return {student,staff};
 };
 async function guarded<T>(signal:AbortSignal,read:(g:{student:boolean;staff:boolean})=>Promise<T>){
  const before=await guard(signal),result=await read(before),after=await guard(signal);
  if(before.student!==after.student||before.staff!==after.staff)return fail();
  return result;
 }
 function student(r:Student):RecordView{
  if(r.centerId!==scope.centerId||!uuid.test(r.row.id))return fail();
  // Legacy Student DTO has no authoritative category. Leave unclassified.
  return {kind:"Student",category:null,record:r};
 }
 function staff(r:Staff):RecordView{
  if(r.centerId!==scope.centerId||!uuid.test(r.row.id)||r.row.category!=="Staff Training")return fail();
  return {kind:"Staff",category:"Staff Training",record:r};
 }
 function exact<R>(page:{records:readonly R[];total:number}){
  if(!Array.isArray(page.records)||page.total!==page.records.length)return fail();
  return page.records;
 }
 function unique(records:readonly RecordView[]){
  if(new Set(records.map(r=>r.record.row.id)).size!==records.length)return fail();
  return records;
 }
 return Object.freeze({
  list:(signal:AbortSignal)=>guarded(signal,async g=>{
   const [students,staffs]=await Promise.all([g.student?ports.student.list(signal):null,g.staff?ports.staff.list(signal):null]);
   const records=unique([...(students?exact(students).map(student):[]),...(staffs?exact(staffs).map(staff):[])]);
   return {records,total:records.length};
  }),
  detail:async(id:string,signal:AbortSignal)=>{
   if(!uuid.test(id))return fail();
   return guarded(signal,async g=>{
    const [s,t]=await Promise.all([g.student?ports.student.detail(id,signal):null,g.staff?ports.staff.detail(id,signal):null]);
    const rows=unique([...(s?[student(s)]:[]),...(t?[staff(t)]:[])]);
    if(rows.some(r=>r.record.row.id!==id))return fail();
    return rows[0]??null;
   });
  },
 });
}
export function createMissionSourcesCandidate(input:{actorId:string;centerId:string;verify:(signal:AbortSignal)=>Promise<Proof>;fetcher:typeof fetch}){
 const scope:SurfaceScope={surface:"BO",centerId:input.centerId};
 return composeMissionSources(input,{verify:input.verify,
  student:{list:s=>assignmentProvider.list(assignmentQuery,scope,input.fetcher,s),detail:(id,s)=>assignmentProvider.detail(id,scope,input.fetcher,s)},
  staff:{list:s=>staffMissionReadProvider.list(staffMissionQuery,scope,input.fetcher,s),detail:(id,s)=>staffMissionReadProvider.detail(id,scope,input.fetcher,s)}
 });
}
