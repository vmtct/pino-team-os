"use client";
import {TagBadge} from "@pino/design-system/react";
import {SurfaceWorkspace,type SurfaceWorkspaceProps} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import type {MissionRegistryTag} from "@/lib/mission-global-tag-registry";
import type {FieldSchema,TableQuery} from "@/lib/workspace-schema";
import type {SurfaceDefinition} from "@/lib/workspace-adapters/contracts";
import {itemDefinition,itemFields,itemQuery} from "./schema";
export type ItemTagState={readonly kind:"ready";readonly tags:readonly MissionRegistryTag[]}|{readonly kind:"loading"|"denied"|"unavailable"};
const field={key:"globalTagIds",label:"Nhãn",type:"multirelation",icon:"◇",width:280,permission:"global_tag.definition.view",readOnly:true,capabilities:{display:true,search:false,filter:false,sort:false,group:false,inlineEdit:false}} as const satisfies FieldSchema;
export type ItemTagFields=readonly [...typeof itemFields,typeof field];
export const itemTagVisualizationQuery:TableQuery<ItemTagFields>={...itemQuery,order:["displayName","globalTagIds",...itemQuery.order.filter(k=>k!=="displayName")],visible:["displayName","globalTagIds",...itemQuery.visible.filter(k=>k!=="displayName")]};
export const itemTagVisualizationDefinition:SurfaceDefinition<ItemTagFields>={...itemDefinition,fields:[...itemFields,field],table:{...itemDefinition.table,columns:[itemDefinition.table.columns[0],{field:"globalTagIds",visible:true},...itemDefinition.table.columns.slice(1)]},drawer:itemDefinition.drawer,detail:{...itemDefinition.detail,overview:{sections:itemDefinition.detail.overview.sections.map(s=>({...s,fields:["globalTagIds",...s.fields]}))}}};
export function itemTagLabel(state:ItemTagState){
 if(state.kind==="loading")return "Đang tải nhãn";
 if(state.kind==="denied")return "Không có quyền xem nhãn";
 if(state.kind!=="ready")return "Không tải được nhãn";
 return state.tags.length?state.tags.map(t=>t.label+(t.status==="ARCHIVED"?" · Lưu trữ":"")).join(", "):"Chưa gắn nhãn";
}
export function ItemTagReadOnlyLabels({state}:{state:ItemTagState}){
 if(state.kind!=="ready"||!state.tags.length)return <span className="pds-tag-missing">{itemTagLabel(state)}</span>;
 return <span className="pds-tag-list" aria-label={itemTagLabel(state)}>{state.tags.map(t=><TagBadge key={t.id} tag={t}/>)}</span>;
}
type Props=Omit<SurfaceWorkspaceProps<ItemTagFields>,"renderReadOnlyCell"|"readOnlyCellLabel"|"renderReadOnlyProperty"|"hasEditablePropertyPresentation"> & {readonly stateFor:(id:string,tagIds?:unknown)=>ItemTagState};
export function ItemTagReadOnlyPresentation({stateFor,...props}:Props){
 const state=(id:string,tagIds?:unknown):ItemTagState=>props.adapter.context.authorize("pinoria.item.view")&&props.adapter.context.authorize("global_tag.definition.view")?stateFor(id,tagIds):{kind:"denied"};
 return <SurfaceWorkspace adapter={props.adapter} navigation={props.navigation} initialQuery={props.initialQuery} actionBindings={props.actionBindings} missionMetadata={props.missionMetadata} roleMetadata={props.roleMetadata} tableHeaderActions={props.tableHeaderActions} drawerReadOnly={props.drawerReadOnly} businessForms={props.businessForms} businessLoaders={props.businessLoaders} detailProperties={props.detailProperties} detailOverview={props.detailOverview} detailHistory={props.detailHistory} detailApprovedExtension={props.detailApprovedExtension}
 renderReadOnlyCell={(r,f)=>f.key==="globalTagIds"?<ItemTagReadOnlyLabels state={state(r.id,r.globalTagIds)}/>:undefined}
 readOnlyCellLabel={(r,f)=>f.key==="globalTagIds"?itemTagLabel(state(r.id,r.globalTagIds)):undefined}
 renderReadOnlyProperty={(r,f)=>f.key==="globalTagIds"?<ItemTagReadOnlyLabels state={state(r.id,r.globalTagIds)}/>:undefined}/>;
}
