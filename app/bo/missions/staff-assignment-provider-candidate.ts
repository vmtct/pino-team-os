/** PAP-2425 / PAP-847: feature-local Staff read provider for the existing BO Missions TDD.
 * Unmounted P2 preparation. No new screen, grant, route or generic mutation.
 * The mixed workspace must independently admit Student and Staff sources.
 */
import type {ModuleRow,TableQuery} from "@/lib/workspace-schema";
import type {ProviderRecord,SurfaceDefinition,SurfaceProvider,SurfaceScope} from "@/lib/workspace-adapters/contracts";
import {formatMissionAuditTime} from "@/lib/bo-mission-audit-projection";
import {createStaffMissionReadClient,StaffMissionReadError} from "@/lib/staff-mission-read-client-candidate";
import {toStaffAssignmentPresentation,type StaffMissionAssignment} from "@/lib/staff-mission-core-contract";
import {expandedAssignmentDefinitionFor,expandedAssignmentFields,expandedAssignmentQuery} from "./assignment-expanded-schema";
import {assignmentSubjectLabel} from "./assignment-subject-presentation";
export const staffMissionReadPermission="staff.mission_assignment.view";
export const staffMissionFields=expandedAssignmentFields.map(field=>({...field,permission:staffMissionReadPermission,readOnly:true as const,capabilities:{...field.capabilities,inlineEdit:false as const}}));
type F=typeof staffMissionFields;
const expanded=expandedAssignmentDefinitionFor({category:"Staff Training",subject:{kind:"Staff",displayName:null},status:"ASSIGNED",execution:"IN_PROGRESS"});
const copyQuery=(query:typeof expandedAssignmentQuery):TableQuery<F>=>({...query,filters:{logic:query.filters.logic,rules:query.filters.rules.map(rule=>rule)}});
export const staffMissionQuery:TableQuery<F>=copyQuery(expandedAssignmentQuery);
/** Same approved module key, table/filter and record anatomy. No Student or fake context-edit authority. */
export const staffMissionReadDefinition:SurfaceDefinition<F>={
 ...expanded,fields:staffMissionFields,capabilities:{read:staffMissionReadPermission,history:staffMissionReadPermission},
 actions:[],table:{...expanded.table,views:{...expanded.table.views,builtIn:expanded.table.views.builtIn.map(view=>({...view,state:copyQuery(view.state)}))},inlineEdit:{enabled:false,fields:[]}},
 drawer:{...expanded.drawer,actions:[]},
 detail:{...expanded.detail,businessTabs:[],history:{kind:"unavailable",reason:"Chưa có nguồn lịch sử Staff Mission được cấp quyền."}},
};
function center(scope:SurfaceScope){if(scope.surface!=="BO")throw Error("BO Center scope required");return scope.centerId;}
function record(row:StaffMissionAssignment,centerId:string):ProviderRecord<F>{
 const presentation=toStaffAssignmentPresentation(row);
 const values:ModuleRow<F>={
  id:row.id,category:"Staff Training",name:row.missionName,code:row.missionCode,student:assignmentSubjectLabel(presentation),
  status:row.status==="CANCELLED"?"Đã hủy":"Đang giao",
  executionStatus:presentation.execution==="COMPLETED"?"Hoàn tất":presentation.execution==="IN_PROGRESS"?"Đang thực hiện":null,
  // Staff event version is not the Student C1 execution version. No invented context/audit actor.
  executionVersion:null,context:null,center:centerId,assignedAt:row.assignedAt,cancelledAt:null,cancelledReason:null,
  createdAt:"—",createdBy:"—",updatedAt:formatMissionAuditTime(row.updatedAt),updatedBy:"—",
 };
 return {row:values,centerId,version:String(row.version)};
}
/** Full keyset read for the existing local-UI table query contract. Bound pages; never truncate as success. */
export const staffMissionReadProvider:SurfaceProvider<F>={
 pagination:"local-ui",
 async list(_query,scope,fetcher,signal){
  const centerId=center(scope),client=createStaffMissionReadClient(fetcher);
  const records:ProviderRecord<F>[]=[],seen=new Set<string>();
  let afterId:string|undefined;
  for(let page=0;page<100;page++){
   signal.throwIfAborted();
   const result=await client.boAssignments(centerId,{limit:100,...(afterId===undefined?{}:{afterId})},signal);
   for(const item of result.items){
    if(seen.has(item.assignment.id))throw Error("Duplicate Staff Mission assignment");
    seen.add(item.assignment.id);records.push(record(item.assignment,centerId));
   }
   if(result.nextCursor===null)return {records,total:records.length};
   if(afterId!==undefined&&result.nextCursor<=afterId)throw Error("Staff Mission cursor did not advance");
   afterId=result.nextCursor;
  }
  throw Error("Staff Mission page bound exceeded");
 },
 async detail(id,scope,fetcher,signal){
  const centerId=center(scope);
  try{return record((await createStaffMissionReadClient(fetcher).boDetail(centerId,id,signal)).assignment,centerId);}
  catch(error){if(error instanceof StaffMissionReadError&&error.status===404)return null;throw error;}
 },
};
