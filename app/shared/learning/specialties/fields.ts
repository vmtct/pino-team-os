import type { FieldSchema } from "@/lib/workspace-schema";
const permission = "catalog.learning.view";
const read = { display:true, search:true, filter:true, sort:true, group:true, inlineEdit:false } as const;
const specialtyBaseFields = [
  {key:"name",label:"Chuyên đề",type:"text",icon:"Aa",width:240},
  {key:"path",label:"Path",type:"relation",icon:"↗",width:180},
  {key:"status",label:"Trạng thái",type:"select",icon:"◉",width:140,options:["Bản nháp","Đang áp dụng","Đã lưu trữ"]},
  {key:"description",label:"Mô tả",type:"textarea",icon:"≡",width:280},
  {key:"levelCount",label:"Cấp",type:"number",icon:"#",width:100},
  {key:"prerequisiteView",label:"Tiên quyết",type:"multirelation",icon:"↗",width:220},
  {key:"tagView",label:"Tag",type:"multiselect",icon:"⌗",width:180},
  {key:"missionCount",label:"Nhiệm vụ",type:"number",icon:"#",width:110},
  {key:"createdTime",label:"Created Time",type:"text",icon:"◷",width:195},
  {key:"createdBy",label:"Created by (User)",type:"text",icon:"Aa",width:205},
  {key:"lastModifiedTime",label:"Last Modified Time",type:"text",icon:"◷",width:195},
  {key:"lastModifiedBy",label:"Last Modified by (User)",type:"text",icon:"Aa",width:230},
] as const;
export const specialtyFields = Object.freeze(specialtyBaseFields.map(field => ({...field,permission,readOnly:true,capabilities:read}))) satisfies readonly FieldSchema[];
