import type {BoField,BoTableState} from "./bo-registration";

export function statusViews(fields:readonly BoField[],state:BoTableState,allowed?:readonly string[]){
 const field=fields.find(f=>f.key==="status"&&f.type==="select");
 if(!field?.options||allowed&&!allowed.includes(field.key))return [];
 const groups=[
  {id:"builtin-pending",name:"Cần xử lý",values:["Chờ duyệt","Cần xử lý","PENDING","PENDING_APPROVAL"]},
  {id:"builtin-approved",name:"Đã duyệt",values:["Đã duyệt","APPROVED"]},
 ];
 return groups.flatMap(({id,name,values})=>{
  const rules=field.options!.filter(v=>values.includes(v)).map(value=>({field:field.key,op:"eq",value,second:""}));
  if(!rules.length)return [];
  return [{id,name,state:{...state,search:"",logic:"OR" as const,rules,hiddenGroups:[],collapsed:[]}}];
 });
}
