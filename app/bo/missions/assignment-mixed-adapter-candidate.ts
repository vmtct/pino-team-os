/** PAP-2425 / PAP-847: native single-workspace read adapter.
 * Select an existing source view permission at bind time; no synthetic OR grant.
 * Every actual row is independently admitted by its own source on every read.
 * Unmounted P2 candidate, consumes the canonical authenticated surface session.
 */
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {surfaceSession,type SurfaceSession,type CenterSource,adapterError} from "@/lib/workspace-adapters/session";
import type {ProviderRecord,SurfaceProvider,SurfaceDefinition} from "@/lib/workspace-adapters/contracts";
import {TddRegistry,type TableQuery,type FieldSchema} from "@/lib/workspace-schema";
import {assignmentDefinition} from "./schema";
import {staffMissionReadDefinition,staffMissionFields,staffMissionQuery} from "./staff-assignment-provider-candidate";
import {createMissionSourcesCandidate} from "./assignment-source-candidate";
const studentView="student.mission_assignment.view",staffView="staff.mission_assignment.view";
type ViewPermission=typeof studentView|typeof staffView;
// Renderer-only subject discriminator, not a new table column, property or filter.
const subjectField={key:"subjectKind",label:"Subject kind",type:"text",icon:"Aa",width:120,permission:studentView,readOnly:true,capabilities:{display:true,search:false,filter:false,sort:false,group:false,inlineEdit:false}} as const satisfies FieldSchema;
export function mixedMissionFields(permission:ViewPermission){
 return [...staffMissionFields.map(f=>({...f,permission})),{...subjectField,permission}] as const;
}
export type MixedMissionFields=ReturnType<typeof mixedMissionFields>;
type F=MixedMissionFields;
const query=(q:typeof staffMissionQuery):TableQuery<F>=>({...q,filters:{logic:q.filters.logic,rules:q.filters.rules.map(r=>r)}});
export const mixedMissionQuery=query(staffMissionQuery);
export function mixedMissionDefinition(permission:ViewPermission):SurfaceDefinition<F>{
 return {...staffMissionReadDefinition,fields:mixedMissionFields(permission),capabilities:{read:permission,history:permission},
  actions:[{id:"assignment-open-complete",label:"Xác nhận hoàn tất",slot:"detail.header",variant:"primary",capability:"read",handler:"openComplete"},{id:"assignment-open-reopen",label:"Mở lại nhiệm vụ",slot:"detail.header",variant:"secondary",capability:"read",handler:"openReopen"},{id:"assignment-retry-staff",label:"Đối chiếu lệnh",slot:"detail.header",variant:"secondary",capability:"read",handler:"retryStaff"}],
  table:{...staffMissionReadDefinition.table,views:{...staffMissionReadDefinition.table.views,builtIn:staffMissionReadDefinition.table.views.builtIn.map(v=>({...v,state:query(v.state)}))}},
  detail:{...staffMissionReadDefinition.detail,businessTabs:assignmentDefinition.detail.businessTabs.map(tab=>({...tab,visibility:{field:"subjectKind",op:"eq",value:"Student"}})),
   history:{kind:"unavailable",reason:"Chưa có nguồn lịch sử cho đối tượng này."}},
 };
}
export async function bindMixedMissionCandidate(session:SurfaceSession,signal:AbortSignal){
 if(session.scope.surface!=="BO")throw adapterError(403);
 const {centerId}=session.scope;
 const principal=await session.refresh(signal);
 const permission=session.context.authorize(studentView)?studentView:session.context.authorize(staffView)?staffView:null;
 if(!permission)throw adapterError(403);
 const source=createMissionSourcesCandidate({actorId:principal.userId,centerId,fetcher:session.transport,verify:async s=>{
  const p=await session.refresh(s);return {actorId:p.userId,centerId,authorize:k=>p.permissionKeys.includes(k)};
 }});
 type RecordView=NonNullable<Awaited<ReturnType<typeof source.detail>>>;
 const project=(r:RecordView):ProviderRecord<F>=>({...r.record,row:{...r.record.row,category:r.category,subjectKind:r.kind}});
 const provider:SurfaceProvider<F>={pagination:"local-ui",
  async list(_query,scope,_fetcher,s){if(scope.surface!=="BO"||scope.centerId!==centerId)throw adapterError(403);const p=await source.list(s);return {records:p.records.map(project),total:p.total};},
  async detail(id,scope,_fetcher,s){if(scope.surface!=="BO"||scope.centerId!==centerId)throw adapterError(403);const r=await source.detail(id,s);return r?project(r):null;}
 };
 const bound=await bindSurface(session,{registry:new TddRegistry(),definition:mixedMissionDefinition(permission),provider},signal);
 // The outer DSA refresh occurs after provider admission. Recheck the actual
 // source permission before returning a row, including that last refresh.
 const check=(row:{subjectKind?:unknown})=>{
  if(row.subjectKind==="Student"?!session.context.authorize(studentView):row.subjectKind==="Staff"?!session.context.authorize(staffView):true)throw adapterError(403);
 };
 return Object.freeze({...bound,get capabilities(){return bound.capabilities;},
  list:async(q:TableQuery<F>,s:AbortSignal)=>{const result=await bound.list(q,s);result.rows.forEach(check);return result;},
  detail:async(id:string,s:AbortSignal)=>{const result=await bound.detail(id,s);if(result)check(result.row);return result;}
 });
}
export async function createMixedMissionAdapterCandidate(input:{centerId:string;centerSource:CenterSource;origin?:string;fetcher?:typeof fetch},signal:AbortSignal){
 const session=surfaceSession("BO",input.origin,input.fetcher,{id:input.centerId,source:input.centerSource});
 try{return await bindMixedMissionCandidate(session,signal);}catch(e){session.dispose();throw e;}
}
