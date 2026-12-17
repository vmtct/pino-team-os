"use client";
/** PAP-2896: optional authorized HO-only projection. Never changes the base Workshop schema or BO binding. */
import {TagBadge} from "@pino/design-system/react";
import type {ReactNode} from "react";
import {useState} from "react";
import {TddRenderer} from "@/app/components/workspace-renderer/Renderer";
import {TddDetail} from "@/app/components/workspace-renderer/Record";
import type {TddWrites} from "@/app/components/workspace-renderer/Editor";
import type {BoRecord,BoField} from "@/lib/bo-registration";
import {TddRegistry,type FieldSchema,type ModuleSchema,type ModuleRow,type TableQuery,type AuthorizationContext} from "@/lib/workspace-schema";
import type {MissionRegistryTag} from "@/lib/mission-global-tag-registry";
import type {WorkshopFields} from "./schema";
export type WorkshopTagState={readonly kind:"ready";readonly tags:readonly MissionRegistryTag[]}|{readonly kind:"loading"|"denied"|"unavailable"};
export type WorkshopTagReader=(id:string)=>WorkshopTagState;
const field={key:"globalTagIds",label:"Nhãn",type:"multirelation",icon:"◇",width:260,permission:"global_tag.definition.view",readOnly:true,capabilities:{display:true,search:false,filter:false,sort:false,group:false,inlineEdit:false}} as const satisfies FieldSchema;
export type WorkshopTagFields=readonly [...WorkshopFields,typeof field];
export function workshopTagProjection(base:ModuleSchema<WorkshopFields>){
 if(base.surface!=="HO")throw Error("Global Tag projection requires HO");
 const registry=new TddRegistry();
 const fields:WorkshopTagFields=[...base.fields,field];
 const schema:ModuleSchema<WorkshopTagFields>={...base,fields,data:{id:base.data.id,list:async()=>{throw Error("Projection is supplied by native Workshop");},detail:async()=>{throw Error("Projection is supplied by native Workshop");}},table:{...base.table,views:{...base.table.views,builtIn:base.table.views.builtIn.map(v=>({...v,state:decorate(v.state)}))},columns:[...base.table.columns.slice(0,2),{field:"globalTagIds",visible:true},...base.table.columns.slice(2)]},drawer:base.drawer,detail:{...base.detail,overview:{sections:base.detail.overview.sections.map((section,index)=>index===0?{...section,fields:["globalTagIds",...section.fields]}:section)}}};
 return {registry,schema:registry.register(schema)};
}
type Projection=ReturnType<typeof workshopTagProjection>;
export function workshopTagLabel(state:WorkshopTagState){
 if(state.kind==="loading")return "Đang tải nhãn";
 if(state.kind==="denied")return "Không có quyền xem nhãn";
 if(state.kind!=="ready")return "Không tải được nhãn";
 return state.tags.length?state.tags.map(t=>t.label+(t.status==="ARCHIVED"?" · Lưu trữ":"")).join(", "):"Chưa gắn nhãn";
}
function Labels({state}:{state:WorkshopTagState}){
 if(state.kind!=="ready"||!state.tags.length)return <span className="pds-tag-missing">{workshopTagLabel(state)}</span>;
 return <span className="pds-tag-list" aria-label={workshopTagLabel(state)}>{state.tags.map(t=><TagBadge key={t.id} tag={t}/>)}</span>;
}
function authorized(context:AuthorizationContext,read:WorkshopTagReader,id:string):WorkshopTagState{
 return context.surface==="HO"&&context.authorize("learning.mytime_workshop.ho_view")&&context.authorize("global_tag.definition.view")?read(id):{kind:"denied"};
}
function project(row:ModuleRow<WorkshopFields>,read:WorkshopTagReader,context:AuthorizationContext):ModuleRow<WorkshopTagFields>{
 const state=authorized(context,read,row.id);
 return {...row,globalTagIds:state.kind==="ready"?state.tags.map(t=>t.id):null};
}
function decorate(query:TableQuery<WorkshopFields>,position=2,visible=true):TableQuery<WorkshopTagFields>{
 const order=[...query.order];const current=[...query.visible];
 const nextOrder:TableQuery<WorkshopTagFields>["order"]=[...order.slice(0,position),"globalTagIds",...order.slice(position)];
 return {...query,order:nextOrder,visible:visible?[...current,"globalTagIds"]:current} as TableQuery<WorkshopTagFields>;
}
function strip(query:TableQuery<WorkshopTagFields>):TableQuery<WorkshopFields>{
 if(query.filters.rules.some(r=>r.field==="globalTagIds")||query.sort?.field==="globalTagIds"||query.group?.field==="globalTagIds")throw Error("Global Tag predicate is not admitted");
 return {...query,order:query.order.filter(k=>k!=="globalTagIds"),visible:query.visible.filter(k=>k!=="globalTagIds")} as TableQuery<WorkshopFields>;
}
export function WorkshopTagList({projection,context,rows,query,onQueryChange,onOpen,headerActions,mobileMenu,read}:{projection:Projection;context:AuthorizationContext;rows:readonly ModuleRow<WorkshopFields>[];query:TableQuery<WorkshopFields>;onQueryChange:(q:TableQuery<WorkshopFields>)=>void;onOpen:(record:BoRecord)=>void;headerActions?:ReactNode;mobileMenu?:ReactNode;read:WorkshopTagReader}){
 const [display,setDisplay]=useState({position:2,visible:true});
 const recordState=(record:BoRecord)=>authorized(context,read,record.id);
 return <TddRenderer view={{kind:"table",headerActions,mobileMenu,props:{registry:projection.registry,schema:projection.schema,context,rows:rows.map(row=>project(row,read,context)),query:decorate(query,display.position,display.visible),status:"ready",onQueryChange:q=>{const base=strip(q);setDisplay({position:Math.max(0,q.order.indexOf("globalTagIds")),visible:q.visible.includes("globalTagIds")});onQueryChange(base)},onOpen,renderReadOnlyCell:(r,f)=>f.key==="globalTagIds"?<Labels state={recordState(r)}/>:undefined,readOnlyCellLabel:(r,f)=>f.key==="globalTagIds"?workshopTagLabel(recordState(r)):undefined}}}/>;
}
export function WorkshopTagDetail({projection,context,row,read,onBack,activeTab,onTabChange,mobileMenu,overviewAfter,writes}:{projection:Projection;context:AuthorizationContext;row:ModuleRow<WorkshopFields>;read:WorkshopTagReader;onBack:()=>void;activeTab?:string;onTabChange?:(tab:string)=>void;mobileMenu?:ReactNode;overviewAfter?:ReactNode;writes?:TddWrites<WorkshopFields>}){
 const nativeWrites:TddWrites<WorkshopTagFields>|undefined=writes?{version:writes.version,editorValue:writes.editorValue,directFields:writes.directFields,onSaved:(saved,version)=>writes.onSaved(saved,version),adapter:{update:async(id,patch,version,ctx,signal)=>{
  if(Object.prototype.hasOwnProperty.call(patch,"globalTagIds"))return {status:"denied"};
  const result=await writes.adapter.update(id,patch,version,ctx,signal);
  return result.status==="saved"?{status:"saved",row:project(result.row,read,context),version:result.version}:result;
 }}}:undefined;
 const readProperty=(r:BoRecord,f:BoField)=>f.key==="globalTagIds"?<Labels state={authorized(context,read,r.id)}/>:undefined;
 return <TddDetail registry={projection.registry} schema={projection.schema} context={context} record={project(row,read,context)} subject={{type:"mytime_workshop",id:row.id}} mobileMenu={mobileMenu} onBack={onBack} activeTab={activeTab} onTabChange={onTabChange} overviewAfter={overviewAfter} writes={nativeWrites} renderReadOnlyProperty={readProperty}/>;
}
