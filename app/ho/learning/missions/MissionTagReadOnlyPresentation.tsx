"use client";
/** PAP-2900: rendering only. No writer, picker, filter, registry management or transport. */
import {TagBadge} from "@pino/design-system/react";
import {SurfaceWorkspace,type SurfaceWorkspaceProps} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import type {MissionRegistryTag} from "@/lib/mission-global-tag-registry";
import {missionTagDefinition,missionTagQuery,type MissionTagFields} from "./mission-tag-tdd-projection";
import {missionIntegratedDefinition} from "./schema";

export type TagVisualState={readonly kind:"ready";readonly tags:readonly MissionRegistryTag[]}|{readonly kind:"unavailable"|"denied"|"loading"};
export const missionTagVisualizationDefinition={
 ...missionTagDefinition,
 drawer:missionIntegratedDefinition.drawer,
};
export {missionTagQuery as missionTagVisualizationQuery};
export function missionTagVisualLabel(state:TagVisualState):string{
 if(state.kind==="loading")return "Đang tải nhãn";
 if(state.kind==="denied")return "Không có quyền xem nhãn";
 if(state.kind==="unavailable")return "Không tải được nhãn";
 if(state.kind!=="ready")return "Không tải được nhãn";
 return state.tags.length?state.tags.map(tag=>tag.label+(tag.status==="ARCHIVED"?" · Lưu trữ":"")).join(", "):"Chưa gắn nhãn";
}
export function MissionTagReadOnlyLabels({state}:{state:TagVisualState}){
 if(state.kind!=="ready"||!state.tags.length)return <span className="pds-tag-missing">{missionTagVisualLabel(state)}</span>;
 return <span className="pds-tag-list" aria-label={missionTagVisualLabel(state)}>{state.tags.map(tag=><TagBadge key={tag.id} tag={tag}/>)}</span>;
}
type Props=Omit<SurfaceWorkspaceProps<MissionTagFields>,"renderReadOnlyCell"|"readOnlyCellLabel"|"renderReadOnlyProperty"|"hasEditablePropertyPresentation"> & {readonly stateFor:(id:string,tagIds?:unknown)=>TagVisualState};
export function MissionTagReadOnlyPresentation({stateFor,...props}:Props){
 const state=(id:string,tagIds?:unknown):TagVisualState=>props.adapter.context.authorize("catalog.learning.view")&&props.adapter.context.authorize("global_tag.definition.view")?stateFor(id,tagIds):{kind:"denied"};
 return <SurfaceWorkspace adapter={props.adapter} navigation={props.navigation} initialQuery={props.initialQuery} actionBindings={props.actionBindings} missionMetadata={props.missionMetadata} roleMetadata={props.roleMetadata} tableHeaderActions={props.tableHeaderActions} drawerReadOnly={props.drawerReadOnly} businessForms={props.businessForms} businessLoaders={props.businessLoaders} detailProperties={props.detailProperties} detailOverview={props.detailOverview} detailHistory={props.detailHistory} detailApprovedExtension={props.detailApprovedExtension}
  renderReadOnlyCell={(row,field)=>field.key==="tagIds"?<MissionTagReadOnlyLabels state={state(row.id,row.tagIds)}/>:undefined}
  readOnlyCellLabel={(row,field)=>field.key==="tagIds"?missionTagVisualLabel(state(row.id,row.tagIds)):undefined}
  renderReadOnlyProperty={(row,field)=>field.key==="tagIds"?<MissionTagReadOnlyLabels state={state(row.id,row.tagIds)}/>:undefined}
 />;
}