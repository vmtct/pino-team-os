"use client";
/** PAP-2895: Central Global Tag visualization, independent of legacy Specialty Tag. */
import {TagBadge} from "@pino/design-system/react";
import {SurfaceWorkspace,type SurfaceWorkspaceProps} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import type {MissionRegistryTag} from "@/lib/mission-global-tag-registry";
import type {FieldSchema,TableQuery} from "@/lib/workspace-schema";
import type {SurfaceDefinition} from "@/lib/workspace-adapters/contracts";
import {specialtyDefinition,specialtyFields,specialtyQuery} from "./schema";
export type SpecialtyTagState={readonly kind:"ready";readonly tags:readonly MissionRegistryTag[]}|{readonly kind:"unavailable"|"denied"|"loading"};
const tagField={key:"globalTagIds",label:"Nhãn",type:"multirelation",icon:"◇",width:280,permission:"global_tag.definition.view",readOnly:true,capabilities:{display:true,search:false,filter:false,sort:false,group:false,inlineEdit:false}} as const satisfies FieldSchema;
export type SpecialtyTagFields=readonly [...typeof specialtyFields,typeof tagField];
const order=["name","path","globalTagIds",...specialtyQuery.order.filter(k=>k!=="name"&&k!=="path")] as const;
const visible=order.filter(k=>k==="globalTagIds"||specialtyQuery.visible.includes(k as typeof specialtyQuery.visible[number]));
export const specialtyTagVisualizationQuery:TableQuery<SpecialtyTagFields>={...specialtyQuery,order,visible};
export const specialtyTagVisualizationDefinition:SurfaceDefinition<SpecialtyTagFields>={
 ...specialtyDefinition,
 fields:[...specialtyFields,tagField],
 table:{...specialtyDefinition.table,columns:order.map(field=>({field,visible:visible.includes(field)}))},
 drawer:specialtyDefinition.drawer,
 detail:{...specialtyDefinition.detail,overview:{sections:specialtyDefinition.detail.overview.sections.map(s=>({...s,fields:["globalTagIds",...s.fields]}))}}
};
export function specialtyTagLabel(state:SpecialtyTagState):string{
 if(state.kind==="loading")return "Đang tải nhãn";
 if(state.kind==="denied")return "Không có quyền xem nhãn";
 if(state.kind!=="ready")return "Không tải được nhãn";
 return state.tags.length?state.tags.map(tag=>tag.label+(tag.status==="ARCHIVED"?" · Lưu trữ":"")).join(", "):"Chưa gắn nhãn";
}
export function SpecialtyTagReadOnlyLabels({state}:{state:SpecialtyTagState}){
 if(state.kind!=="ready"||!state.tags.length)return <span className="pds-tag-missing">{specialtyTagLabel(state)}</span>;
 return <span className="pds-tag-list" aria-label={specialtyTagLabel(state)}>{state.tags.map(tag=><TagBadge key={tag.id} tag={tag}/>)}</span>;
}
type Props=Omit<SurfaceWorkspaceProps<SpecialtyTagFields>,"renderReadOnlyCell"|"readOnlyCellLabel"|"renderReadOnlyProperty"|"hasEditablePropertyPresentation"> & {readonly stateFor:(id:string,tagIds?:unknown)=>SpecialtyTagState};
export function SpecialtyTagReadOnlyPresentation({stateFor,...props}:Props){
 const state=(id:string,tagIds?:unknown):SpecialtyTagState=>props.adapter.context.authorize("catalog.learning.view")&&props.adapter.context.authorize("global_tag.definition.view")?stateFor(id,tagIds):{kind:"denied"};
 return <SurfaceWorkspace adapter={props.adapter} navigation={props.navigation} initialQuery={props.initialQuery} actionBindings={props.actionBindings} missionMetadata={props.missionMetadata} roleMetadata={props.roleMetadata} tableHeaderActions={props.tableHeaderActions} drawerReadOnly={props.drawerReadOnly} businessForms={props.businessForms} businessLoaders={props.businessLoaders} detailProperties={props.detailProperties} detailOverview={props.detailOverview} detailHistory={props.detailHistory} detailApprovedExtension={props.detailApprovedExtension}
  renderReadOnlyCell={(r,f)=>f.key==="globalTagIds"?<SpecialtyTagReadOnlyLabels state={state(r.id,r.globalTagIds)}/>:undefined}
  readOnlyCellLabel={(r,f)=>f.key==="globalTagIds"?specialtyTagLabel(state(r.id,r.globalTagIds)):undefined}
  renderReadOnlyProperty={(r,f)=>f.key==="globalTagIds"?<SpecialtyTagReadOnlyLabels state={state(r.id,r.globalTagIds)}/>:undefined}/>;
}