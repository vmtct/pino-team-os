import type { BoModule, BoRecord } from "./bo-registration";
import type { BoAccessRole, BoCenter, BoStaffRecord } from "./bo-model";
import type { BoAccessRoleDetail, BoAccessSystemUser } from "./bo-access-model";
import { hoCentersModule, mapHoCenters } from "./ho-centers";
import {hoA1Modules,type HoA1Module} from "./ho-a1";
import { HO_PAGE_PATHS } from "./ho-routes";

export type HoModule = "paths" | "specialties" | "mytimeWorkshops" | "bills" | "productPlans" | "learningSpaces" | "checklist" | "globalTerms" | "centers" | "walkinPasses" | "termWeeks" | "shiftTemplates" | "staffs" | "staffLinks" | "people" | "users" | "roles" | "audits" | "tddReference" | "classroomDiaries" | "postApproval" | "tvPolicies" | "customAttributes" | "starterSets" | "wishPolicies" | "wishBanners" | HoA1Module;
export const hoRoutes: Record<HoModule, string> = HO_PAGE_PATHS;
// PAP-1542 / PAP-220: Staff registration link is an attribute of Centers, not an HO module.
export const hoModules: Record<Exclude<HoModule,"staffLinks">,BoModule> = {
 paths: {label:"Path",group:"Learning",fields:[
  {key:"name",label:"Tên Path",type:"text",icon:"Aa",w:250,readonly:true},
  {key:"code",label:"Mã Path",type:"text",icon:"#",w:205,readonly:true},
  {key:"group",label:"Nhóm",type:"text",icon:"Aa",w:115,readonly:true},
  {key:"status",label:"Trạng thái",type:"text",icon:"◉",w:145,readonly:true},
  {key:"createdAt",label:"Created Time",type:"text",icon:"◷",w:225,readonly:true},
  {key:"createdBy",label:"Created by (User)",type:"text",icon:"Aa",w:220,readonly:true},
 ]},
 specialties: {label:"Chuyên đề",group:"Learning",fields:[
  {key:"name",label:"Chuyên đề",type:"text",icon:"Aa",w:240,readonly:true},
  {key:"path",label:"Path",type:"text",icon:"▣",w:180,readonly:true},
  {key:"status",label:"Trạng thái",type:"text",icon:"◉",w:140,readonly:true},
  {key:"description",label:"Mô tả",type:"textarea",icon:"≡",w:280,readonly:true},
  {key:"levelCount",label:"Cấp",type:"number",icon:"#",w:100,readonly:true},
  {key:"prerequisiteView",label:"Tiên quyết",type:"text",icon:"↗",w:220,readonly:true},
  {key:"tagView",label:"Tag",type:"text",icon:"#",w:180,readonly:true},
  {key:"missionCount",label:"Nhiệm vụ",type:"number",icon:"#",w:110,readonly:true},
 ]},
 mytimeWorkshops:{label:"Workshop MyTime",group:"Open Studio",fields:[]},
 postApproval:{label:"Duyệt bài đăng",group:"Content",fields:[]},
 bills: {label:"Bills",group:"Tài chính",fields:[]},
 productPlans:{label:"Gói học",group:"Tài chính",fields:[]},
 learningSpaces:{label:"Không gian học",group:"Learning",fields:[]},
 checklist:{label:"Checklist",group:"Learning",fields:[]},
 globalTerms: {label:"Global Terms",group:"Operating Cycle",fields:[
  {key:"name",label:"Tên học kỳ",type:"text",icon:"Aa",w:260,readonly:true},
  {key:"code",label:"Mã",type:"text",icon:"#",w:160,readonly:true},
  {key:"startDate",label:"Bắt đầu",type:"date",icon:"◷",w:140,readonly:true},
  {key:"endDate",label:"Kết thúc",type:"date",icon:"◷",w:140,readonly:true},
  {key:"weekCount",label:"Số tuần",type:"number",icon:"#",w:100,readonly:true},
 ]},
 classroomDiaries: {label:"Nhật ký lớp học",group:"School",fields:[
  {key:"student",label:"Học viên",type:"text",icon:"Aa",w:225,readonly:true},
  {key:"mission",label:"Nhiệm vụ",type:"text",icon:"▣",w:240,readonly:true},
  {key:"center",label:"Center",type:"text",icon:"⌖",w:270,readonly:true},
  {key:"className",label:"Lớp / bối cảnh",type:"text",icon:"▣",w:240,readonly:true},
  {key:"date",label:"Ngày học",type:"text",icon:"⌁",w:140,readonly:true},
  {key:"submitter",label:"Người Submit",type:"text",icon:"Aa",w:235,readonly:true},
  {key:"status",label:"Trạng thái",type:"text",icon:"◉",w:140,readonly:true},
  {key:"diaryCode",label:"Diary ID",type:"text",icon:"#",w:300,readonly:true},
 ]},
 starterSets: {label:"Starter Set",group:"Pinoria",fields:[]},
 wishPolicies:{label:"Wish Policy",group:"Pinoria",fields:[]},
 wishBanners:{label:"Wish Banner",group:"Pinoria",fields:[]},
 tvPolicies: {label:"Pinoria TV",group:"Pinoria",fields:[]},
 customAttributes: {label:"Custom Attributes",group:"System",fields:[]},
 tddReference: {label:"TDD Reference",group:"System",fields:[{key:"name",label:"Demo",type:"text",icon:"Aa",w:240,readonly:true}]},
 centers: {...hoCentersModule,group:"Network"},
 shiftTemplates:{label:"Mẫu ca",group:"Workforce",fields:[
  {key:"displayLabel",label:"Mẫu ca",type:"text",icon:"Aa",w:240,readonly:true},
  {key:"code",label:"Mã",type:"text",icon:"#",w:140,readonly:true},
  {key:"startLocalTime",label:"Bắt đầu",type:"text",icon:"◷",w:120,readonly:true},
  {key:"endLocalTime",label:"Kết thúc",type:"text",icon:"◷",w:120,readonly:true},
  {key:"status",label:"Trạng thái",type:"text",icon:"◉",w:130,readonly:true},
 ]},
 termWeeks:{label:"TermWeek",group:"Workforce",fields:[
  {key:"name",label:"Tuần",type:"text",icon:"Aa",w:235,readonly:true},
  {key:"code",label:"Mã tuần",type:"text",icon:"#",w:130,readonly:true},
  {key:"startDate",label:"Bắt đầu",type:"date",icon:"◷",w:145,readonly:true},
  {key:"endDate",label:"Kết thúc",type:"date",icon:"◷",w:145,readonly:true},
  {key:"rhythmKey",label:"Nhịp",type:"text",icon:"Aa",w:140,readonly:true},
 ]},
 walkinPasses:{label:"Pass Trạm Nghệ Thuật",group:"Open Studio",fields:[
  {key:"code",label:"Mã Pass",type:"text",icon:"#",w:260,readonly:true},
  {key:"status",label:"Trạng thái",type:"text",icon:"◉",w:145,readonly:true},
  {key:"path",label:"Path",type:"text",icon:"▣",w:115,readonly:true},
  {key:"parent",label:"Parent ID",type:"text",icon:"@",w:260,readonly:true},
  {key:"center",label:"Center ID",type:"text",icon:"⌖",w:260,readonly:true},
 ]},
 staffs:{label:"Staff",group:"Workforce",fields:[
  {key:"name",label:"Nhân sự",type:"text",icon:"Aa",w:220,readonly:true},
  {key:"id",label:"Staff ID",type:"id",icon:"#",w:240,readonly:true},
  {key:"status",label:"Trạng thái",type:"select",icon:"◉",w:120,readonly:true},
  {key:"roleLabel",label:"Chức danh",type:"text",icon:"Aa",w:170,readonly:true},
  {key:"department",label:"Bộ phận",type:"text",icon:"Aa",w:170,readonly:true},
 ]},
 ...hoA1Modules,
 people: {label:"Person",group:"System",fields:[]},
 users: {label:"Users",group:"System",fields:[
  {key:"name",label:"Account",type:"text",icon:"Aa",w:260,readonly:true},
  {key:"id",label:"User ID",type:"id",icon:"#",w:270,readonly:true},
  {key:"status",label:"Status",type:"select",icon:"◉",w:115,readonly:true},
  {key:"staffMemberId",label:"Staff link",type:"id",icon:"@",w:270,readonly:true},
  {key:"roleAssignments",label:"Assigned roles / scopes",type:"multiselect",icon:"▦",w:320,readonly:true},
 ]},
 roles: {label:"Roles",group:"System",fields:[
  {key:"name",label:"Tên vai trò",type:"text",icon:"Aa",w:280,readonly:true},
  {key:"id",label:"Role ID",type:"id",icon:"#",w:265,readonly:true,defaultVisible:false},
  {key:"roleKey",label:"Role Key",type:"text",icon:"⌘",w:180,readonly:true,defaultVisible:false},
  {key:"roleType",label:"Loại",type:"select",icon:"▣",w:110,readonly:true},
  {key:"status",label:"Trạng thái",type:"select",icon:"◉",w:120,readonly:true},
  {key:"permissionCount",label:"Số quyền",type:"number",icon:"≡",w:110,readonly:true},
  {key:"assignmentCount",label:"Số phân công",type:"number",icon:"@",w:135,readonly:true},
  {key:"permissionKeys",label:"Danh sách quyền",type:"multiselect",icon:"▦",w:340,readonly:true,defaultVisible:false},
  {key:"description",label:"Mô tả",type:"textarea",icon:"≡",w:250,readonly:true,defaultVisible:false},
 ]},
 audits: {label:"Access Audit",group:"System",fields:[{key:"name",label:"Event",type:"text",icon:"≡",w:250,readonly:true}]},
};
export const mapHoStaffs=(rows:BoStaffRecord[]):BoRecord[]=>rows.map(r=>({id:r.id,name:r.displayLabel,status:r.status,roleLabel:r.roleLabel,department:r.department}));
export const mapHoUsers = (rows: BoAccessSystemUser[]): BoRecord[] => rows.map(u=>({
 id:u.id,name:u.email ?? u.id,status:u.status,staffMemberId:u.staffMemberId,
 roleAssignments:u.assignments.map(a=>[a.roleName,a.scopeType,a.scopeId].filter(Boolean).join(" · ")),
}));
export const mapHoRoleDirectory = (roles: BoAccessRole[]): BoRecord[] => roles.map(role=>({
 id:role.id,name:role.displayName,roleKey:role.roleKey,roleType:role.roleType,
 status:role.status,description:role.description,permissionCount:role.permissionCount,
 assignmentCount:role.assignmentCount,permissionKeys:[],
}));
export const mapHoRoles = (roles: BoAccessRole[],details: BoAccessRoleDetail[]): BoRecord[] => {
 const byId=new Map(details.map(d=>[d.id,d]));
 return roles.map(role=>{
  const d=byId.get(role.id);
  if (!d) throw new Error("Thiếu dữ liệu chi tiết Role.");
  return {id:role.id,name:role.displayName,roleKey:role.roleKey,roleType:role.roleType,status:role.status,description:role.description,
    permissionCount:role.permissionCount,assignmentCount:role.assignmentCount,permissionKeys:d.permissionKeys};
 });
};
export {mapHoCenters};
