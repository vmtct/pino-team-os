/** PAP-2492: isolated, approved Staff synthetic Access assignment; no real grant or transport. */
import {STAFF_DIRECTORY_MOCK_ID,staffDirectoryFixture} from "./staff-directory-m1-fixture";
import {prepareAssignment,prepareRemoval,type Scope,type Snapshot,type RoleChoice,type ScopeTarget} from "@/app/shared/staff/staff-access-presentation-model";
export const STAFF_ASSIGNMENT_MOCK_ID="STAFF-ASSIGNMENT-MOCK-001";
const accountId="STAFF-ACCOUNT-MOCK-001";
const roles:readonly RoleChoice[]=[
 {id:"STAFF-ROLE-MOCK-001",label:String(staffDirectoryFixture().role),active:true,protected:false,scopes:["CENTER","PATH","RUNNING_CLASS"]},
 {id:"STAFF-ROLE-MOCK-002",label:"Hỗ trợ lớp (M1)",active:true,protected:false,scopes:["CENTER","PATH","RUNNING_CLASS"]}
];
export function createStaffAssignmentM1Fixture(centerId:string){
 const targets:readonly ScopeTarget[]=[{type:"PATH",id:"STAFF-PATH-MOCK-001",label:"Path mẫu",active:true},{type:"RUNNING_CLASS",id:"STAFF-CLASS-MOCK-001",label:"Lớp mẫu",active:true}];
 const centers=[{id:centerId,label:"Cơ sở đang chọn",active:true}];
 const options=[{key:"CENTER",label:"Cơ sở đang chọn",scope:{type:"CENTER",id:centerId} as Scope},...targets.map(t=>({key:t.id,label:(t.type==="PATH"?"Path · ":"Lớp · ")+t.label,scope:{type:t.type,id:t.id} as Scope}))];
 let snapshot:Snapshot={staffId:STAFF_DIRECTORY_MOCK_ID,revision:1,employment:"active",accountStatus:"active",accountId,affiliationIds:[centerId],assignments:[{id:STAFF_ASSIGNMENT_MOCK_ID,roleId:roles[0]!.id,scope:options[0]!.scope,protected:false}]};
 function assertScope(staffId:string,admittedCenter:string){
  if(staffId!==STAFF_DIRECTORY_MOCK_ID||admittedCenter!==centerId)throw Error("Phân công mẫu không thuộc phạm vi");
 }
 function read(staffId:string,admittedCenter:string){
  assertScope(staffId,admittedCenter);
  const assignment=snapshot.assignments[0]!;
  return {snapshot:structuredClone(snapshot),roleId:assignment.roleId,roleLabel:roles.find(r=>r.id===assignment.roleId)!.label,scopeKey:options.find(o=>o.scope.type===assignment.scope.type&&o.scope.id===assignment.scope.id)!.key};
 }
 return {roles,options,read,replace(request:{staffId:string;centerId:string;accountId:string;assignmentId:string;expectedVersion:number;roleId:string;scopeKey:string}){
  assertScope(request.staffId,request.centerId);
  const current=snapshot.assignments[0]!,scope=options.find(o=>o.key===request.scopeKey)?.scope;
  if(request.accountId!==snapshot.accountId||request.assignmentId!==current.id||request.expectedVersion!==snapshot.revision||snapshot.employment!=="active"||snapshot.accountStatus!=="active"||!scope)throw Error("Phân công không hợp lệ hoặc đã thay đổi");
  if(current.roleId===request.roleId&&current.scope.type===scope.type&&current.scope.id===scope.id)return read(request.staffId,request.centerId);
  if(prepareRemoval(snapshot,{staffId:request.staffId,revision:request.expectedVersion,assignmentId:request.assignmentId}).kind!=="ready"||prepareAssignment(snapshot,{staffId:request.staffId,revision:request.expectedVersion,roleId:request.roleId,scope},roles,centers,targets).kind!=="ready")throw Error("Không được phép điều chỉnh vai trò hoặc phạm vi");
  snapshot={...snapshot,revision:snapshot.revision+1,assignments:[{...current,roleId:request.roleId,scope:structuredClone(scope)}]};
  return read(request.staffId,request.centerId);
 }};
}
export type StaffAssignmentM1Fixture=ReturnType<typeof createStaffAssignmentM1Fixture>;
