// PAP-2439 / PAP-759. Native typed TDD presentation for the local Checklist fixture.
import { TddRegistry, type FieldSchema, type ModuleSchema, type ModuleRow, type TableQuery } from "@/lib/workspace-schema";
import type { ChecklistItem, ChecklistMode, ChecklistStatus } from "@/lib/pap2439-checklist-fixture";

// This is a synthetic presentation capability, not a registered live ACL or grant.
export const CHECKLIST_PREVIEW = "checklist.local-preview";
export const modes = ["Checkbox", "Checkbox + ảnh"] as const;
export const statuses = ["Nháp", "Đã xuất bản", "Ngừng sử dụng"] as const;
export const displayMode = (mode: ChecklistMode) => mode === "CHECK_PHOTO" ? modes[1] : modes[0];
export const displayStatus = (status: ChecklistStatus) => status === "PUBLISHED" ? statuses[1] : status === "RETIRED" ? statuses[2] : statuses[0];
const base = {display:true,search:false,filter:false,sort:false,group:false,inlineEdit:false} as const;
const searchable = {...base,search:true,filter:true,sort:true};
const editable = {...searchable,inlineEdit:true};
const choice = {...base,filter:true,sort:true,group:true};
const ro = {permission:CHECKLIST_PREVIEW as string,readOnly:true} as const;
const rw = {permission:CHECKLIST_PREVIEW as string,readOnly:false} as const;
export const checklistFields = [
 {key:"name",label:"Checklist Item",type:"text",icon:"Aa",width:270,...rw,required:true,validation:{minLength:1,maxLength:200},capabilities:editable},
 {key:"mode",label:"Yêu cầu thực hiện",type:"select",icon:"◉",width:170,...rw,required:true,options:modes,capabilities:{...choice,inlineEdit:true}},
 {key:"status",label:"Trạng thái",type:"select",icon:"◉",width:140,...ro,options:statuses,capabilities:choice},
 {key:"itemId",label:"Checklist ID",type:"id",icon:"#",width:200,...ro,capabilities:base},
 {key:"version",label:"Version",type:"number",icon:"#",width:95,...ro,capabilities:base},
 {key:"createdAt",label:"Created Time",type:"datetime",icon:"◷",width:170,...ro,capabilities:base},
 {key:"createdBy",label:"Created By",type:"text",icon:"@",width:150,...ro,capabilities:base},
 {key:"updatedAt",label:"Last Modified Time",type:"datetime",icon:"◷",width:170,...ro,capabilities:base},
 {key:"updatedBy",label:"Last Modified By",type:"text",icon:"@",width:150,...ro,capabilities:base},
] as const satisfies readonly FieldSchema[];
export type ChecklistFields = typeof checklistFields;
const order = ["name","mode","status","createdAt","createdBy","updatedAt","updatedBy","itemId","version"] as const;
const visible = order.filter(key=>key!=="itemId"&&key!=="version");
export const checklistQuery:TableQuery<ChecklistFields>={search:"",filters:{logic:"AND",rules:[]},sort:null,group:null,order,visible,page:1,pageSize:15};
const sections=[
 {id:"identity",label:"Thông tin chung",fields:["name","mode","status","itemId","version"]},
 {id:"audit",label:"System",fields:["createdAt","createdBy","updatedAt","updatedBy"],collapsed:true},
] as const;
export const checklistDefinition:ModuleSchema<ChecklistFields>={
 version:1,classification:"TDD_DEFAULT",surface:"HO",key:"checklist",label:"Checklist",group:"Learning",fields:checklistFields,
 capabilities:{read:CHECKLIST_PREVIEW,create:CHECKLIST_PREVIEW,edit:CHECKLIST_PREVIEW},
 table:{
  identity:{field:"name",pinned:"left",hideable:false,reorderable:false},columns:order.map(field=>({field,visible:field!=="itemId"&&field!=="version"})),
  search:{fields:["name"],normalization:"vi-diacritic-insensitive"},filters:{fields:["name","mode","status"],mode:"flat",logic:"AND"},
  sort:{fields:["name","mode","status"],mode:"single",nulls:"last",tieBreak:"record-id"},group:{fields:["mode","status"],mode:"single"},
  views:{builtIn:[],saved:{kind:"local-ui"},actions:["add","apply","rename","delete","reorder"]},
  pagination:{sizes:[8,15,30],defaultSize:15,mode:"local-ui"},inlineEdit:{enabled:true,fields:["name","mode"]},
  interaction:{settings:["properties","grouping","filters","quick-views"],quickView:"separate-opener",keyboard:"canonical",undo:"local-ui-only"}
 },
 drawer:{density:"one-column",sections,actions:[]},
 detail:{overview:{sections},businessTabs:[],history:{kind:"unavailable",reason:"M1 · Chưa kết nối lịch sử Core."}},
 data:{id:"pap2439-local-fixture",list:async()=>({rows:[],total:0}),detail:async()=>null},
};
export const checklistRegistry=new TddRegistry();
export const checklistSchema=checklistRegistry.register(checklistDefinition);
export function projectChecklist(item:ChecklistItem):ModuleRow<ChecklistFields>{
 return {id:item.id,name:item.label,mode:displayMode(item.mode),status:displayStatus(item.status),itemId:item.id,version:item.version,createdAt:null,createdBy:null,updatedAt:null,updatedBy:null};
}

/** Runtime permissions are the existing Core catalog identities, not the
 * local-preview capability. Both schemas retain the same native TDD fields. */
export const CHECKLIST_HO_VIEW="delivery.checklist.ho_view";
export const CHECKLIST_HO_MANAGE="delivery.checklist.ho_manage";
const runtimeFields=checklistFields.map(field=>({...field,permission:CHECKLIST_HO_VIEW})) as unknown as ChecklistFields;
export const runtimeChecklistRegistry=new TddRegistry();
export const runtimeChecklistSchema=runtimeChecklistRegistry.register({...checklistDefinition,fields:runtimeFields,capabilities:{read:CHECKLIST_HO_VIEW,create:CHECKLIST_HO_MANAGE,edit:CHECKLIST_HO_MANAGE},detail:{...checklistDefinition.detail,history:{kind:"unavailable",reason:"Chưa có dữ liệu lịch sử từ Core."}},data:{...checklistDefinition.data,id:"pap2439-verified-catalog-presentation"}});
