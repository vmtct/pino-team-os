"use client";
/** PAP-2822 — composable native HO Mission review presentation.
 * Parent canonical route owns admission and existing Mission action coordination.
 * This module never mounts a route or writes Core. Unknown associations stay unknown.
 */
import {useCallback,useEffect,useMemo,useRef,useState} from "react";
import {TagBadge,TagPicker,TagFilter,type TagCommitResult} from "@pino/design-system/react";
import {SurfaceWorkspace,type SurfaceWorkspaceProps} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import {TddRegistry} from "@/lib/workspace-schema";
import {surfaceSession} from "@/lib/workspace-adapters/session";
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {browserTddNavigation} from "@/lib/workspace-adapters/navigation";
import type {BoRecord} from "@/lib/bo-registration";
import {BoApiError} from "@/lib/bo-api-error";
import {missionIntegratedProvider} from "./schema";
import {bindMissionTagNativeReview,type MissionTagNativeAdmission} from "@/lib/mission-tag-native-review-session";
import type {AssociationReviewSnapshot} from "@/lib/mission-tag-association-review";
import type {MissionRegistryTag} from "@/lib/mission-global-tag-registry";
import {createMissionTagProvider,filterMissionTagAdapter,missionTagDefinition,missionTagQuery,missionTagLabel,isMissionTagReviewRecord,type MissionTagFields} from "./mission-tag-tdd-projection";

import {missionTagRequestKey} from "./mission-tag-request-key";
export async function openMissionTagNativeWorkspace(admission:MissionTagNativeAdmission,signal:AbortSignal){
 const session=surfaceSession("HO",undefined);
 const review=bindMissionTagNativeReview(admission,session);
 const projection=createMissionTagProvider(missionIntegratedProvider,review,session.context.authorize);
 try{
  const adapter=await bindSurface(session,{registry:new TddRegistry(),definition:missionTagDefinition,provider:projection.provider},signal);
  if(adapter.userId!==admission.actorId||!adapter.context.authorize("global_tag.definition.view")||!adapter.context.authorize("learning.mission.manage"))throw new BoApiError(403,"Mission tag review denied.",null);
  signal.throwIfAborted();
  const navigation=browserTddNavigation("HO","missions",missionTagQuery);
  let closed=false;
  const dispose=()=>{if(!closed){closed=true;projection.clear();review.dispose();adapter.dispose()}};
  return Object.freeze({adapter,navigation,projection,review,admission,dispose});
 }catch(error){projection.clear();review.dispose();throw error}
}
export type MissionTagWorkspaceReady=Awaited<ReturnType<typeof openMissionTagNativeWorkspace>>;
type Ready=MissionTagWorkspaceReady;
type Edit={anchor:HTMLElement;snapshot:AssociationReviewSnapshot;options:readonly MissionRegistryTag[];keys:Map<string,string>};
function matchingChoices(tags:readonly MissionRegistryTag[],query:string){
 const q=query.trim().toLocaleLowerCase("vi");
 return tags.filter(t=>t.label.toLocaleLowerCase("vi").includes(q));
}
function Labels({snapshot}:{snapshot:AssociationReviewSnapshot|null}){
 if(!snapshot)return <span aria-label="Nhãn chưa có dữ liệu">—</span>;
 return <span className="pds-tag-list">{snapshot.tags.length?snapshot.tags.map(t=><TagBadge key={t.id} tag={t}/>):<span className="pds-tag-missing">Chưa gắn nhãn</span>}</span>;
}
function canManage(ready:Ready,record:BoRecord,canEdit:(id:string)=>boolean){
 return isMissionTagReviewRecord(record.id)&&ready.adapter.context.authorize("catalog.learning.view")&&
  ready.adapter.context.authorize("global_tag.definition.view")&&ready.adapter.context.authorize("learning.mission.manage")&&
  ready.projection.snapshotFor(record)?.status==="ACTIVE"&&canEdit(record.id);
}
function Property({ready,record,canEdit,canRenderEdit,acquireActionLock,onSaved}:{ready:Ready;record:BoRecord;canEdit:(id:string)=>boolean;canRenderEdit:(id:string)=>boolean;acquireActionLock:(id:string)=>(()=>void)|null;onSaved:()=>void}){
 const snap=ready.projection.snapshotFor(record);
 const [edit,setEdit]=useState<Edit|null>(null),[query,setQuery]=useState(""),[pending,setPending]=useState(false),[error,setError]=useState("");
 const read=useRef<AbortController|null>(null);
 const actionLock=useRef<(()=>void)|null>(null);
 const release=()=>{const unlock=actionLock.current;actionLock.current=null;unlock?.()};
 useEffect(()=>()=>{read.current?.abort();release()},[ready,record.id]);
 const allowed=()=>canManage(ready,record,canEdit);
 const eligible=()=>actionLock.current!==null&&allowed();
 const close=()=>{read.current?.abort();release();setEdit(null);setPending(false)};
 const open=async(anchor:HTMLElement)=>{
  if(!allowed()||pending||actionLock.current)return;
  const unlock=acquireActionLock(record.id);if(!unlock)return;
  actionLock.current=unlock;
  read.current?.abort();const ctl=new AbortController();read.current=ctl;setPending(true);setError("");setQuery("");
  let opened=false;
  try{
   const fresh=await ready.review.read(record.id,ctl.signal),options=await ready.review.choices(ctl.signal);
   ctl.signal.throwIfAborted();
   if(!anchor.isConnected||!eligible()||fresh.coreVersion!==snap?.coreVersion||fresh.reviewRevision!==snap.reviewRevision){
    setError("Mission hoặc nhãn đã thay đổi. Mở lại bản ghi.");return;
   }
   setEdit({anchor,snapshot:fresh,options,keys:new Map()});opened=true;
  }catch{if(!ctl.signal.aborted)setError("Không tải được danh mục nhãn.")}
  finally{if(!opened&&actionLock.current===unlock)release();if(!ctl.signal.aborted)setPending(false)}
 };
 const canDetach=(id:string)=>eligible()&&ready.admission.allowArchivedDetach&&edit?.snapshot.tags.some(t=>t.id===id&&t.status==="ARCHIVED")===true;
 return <>
 {canManage(ready,record,canRenderEdit)?<button type="button" className="v24-prop-value writable" aria-label="Sửa Nhãn" disabled={pending} onClick={e=>void open(e.currentTarget)}><Labels snapshot={snap}/><span className="v24-edit-glyph" aria-hidden="true">✎</span></button>:<span className="v24-prop-value readonly" aria-label="Chỉ đọc Nhãn"><Labels snapshot={snap}/></span>}
 {error&&<span role="alert">{error}</span>}
 {edit&&<TagPicker anchor={edit.anchor} surface="ho" value={edit.snapshot.tags.map(t=>t.id)} selectedTags={edit.snapshot.tags}
 options={matchingChoices(edit.options,query)} query={query} onQueryChange={setQuery} canEdit={eligible} canDetachArchived={canDetach}
 onCommit={async(ids,{signal}):Promise<TagCommitResult>=>{
  if(!eligible())return {status:"denied"};
  const fingerprint=JSON.stringify([...ids].sort());
  let key=edit.keys.get(fingerprint);
  if(!key){key=missionTagRequestKey();edit.keys.set(fingerprint,key)}
  const result=await ready.review.save(edit.snapshot,ids,key,signal,eligible);
  return result.status==="saved"?{status:"saved",value:result.value}:{status:result.status};
 }} onSaved={()=>{onSaved()}} onClose={close}/>}</>;
}
type PresentationProps=Omit<SurfaceWorkspaceProps<MissionTagFields>,"adapter"|"navigation"|"initialQuery"|"renderReadOnlyCell"|"readOnlyCellLabel"|"renderReadOnlyProperty"|"hasEditablePropertyPresentation"> & {
 ready:Ready;canEdit:(recordId:string)=>boolean;canRenderEdit:(recordId:string)=>boolean;acquireActionLock:(recordId:string)=>(()=>void)|null;
};
export function MissionTagNativePresentation({ready,canEdit,canRenderEdit,acquireActionLock,tableHeaderActions,...props}:PresentationProps){
 const [filter,setFilter]=useState<readonly string[]>([]),[search,setSearch]=useState(""),[choices,setChoices]=useState<readonly MissionRegistryTag[]>([]);
 const [state,setState]=useState<"idle"|"loading"|"ready"|"error">("idle");
 const request=useRef<AbortController|null>(null);
 const refresh=useCallback(async()=>{
  request.current?.abort();const ctl=new AbortController();request.current=ctl;setState("loading");
  try{const next=await ready.review.choices(ctl.signal);ctl.signal.throwIfAborted();setChoices(next);setFilter(ids=>ids.filter(id=>next.some(t=>t.id===id)));setState("ready")}
  catch{if(!ctl.signal.aborted){setChoices([]);setFilter([]);setState("error")}}
 },[ready]);
 useEffect(()=>()=>request.current?.abort(),[ready]);
 const adapter=useMemo(()=>filterMissionTagAdapter(ready.adapter,filter),[ready,filter]);
 const canView=ready.adapter.context.authorize("catalog.learning.view")&&ready.adapter.context.authorize("global_tag.definition.view");
 return <SurfaceWorkspace actionBindings={props.actionBindings} missionMetadata={props.missionMetadata} roleMetadata={props.roleMetadata} drawerReadOnly={props.drawerReadOnly} businessForms={props.businessForms} businessLoaders={props.businessLoaders} detailProperties={props.detailProperties} detailOverview={props.detailOverview} detailHistory={props.detailHistory} detailApprovedExtension={props.detailApprovedExtension} adapter={adapter} navigation={ready.navigation} initialQuery={missionTagQuery}
 tableHeaderActions={<>{tableHeaderActions}{canView&&<details onToggle={e=>{if(e.currentTarget.open)void refresh()}} className="pap2822-filter">
 <summary>Lọc nhãn{filter.length?" ("+filter.length+")":""}</summary>

 <p>Phạm vi nhãn M1B: hai Mission QA đã xác minh.</p>
 {state==="error"?<p role="alert">Không tải được danh mục nhãn.</p>:<TagFilter options={matchingChoices(choices,search)} value={filter} query={search} onQueryChange={setSearch} loading={state==="loading"} disabled={state!=="ready"} onChange={ids=>setFilter(ids)}/>}
 </details>}</>}
 renderReadOnlyCell={(r,f)=>f.key==="tagIds"?<Labels snapshot={ready.projection.snapshotFor(r)}/>:undefined}
 readOnlyCellLabel={(r,f)=>f.key==="tagIds"?missionTagLabel(ready.projection.snapshotFor(r)?.tags??null):undefined}
 hasEditablePropertyPresentation={(r,f)=>f.key==="tagIds"&&canManage(ready,r,canRenderEdit)}
 renderReadOnlyProperty={(r,f,saved)=>f.key==="tagIds"?<Property key={r.id} ready={ready} record={r} canEdit={canEdit} canRenderEdit={canRenderEdit} acquireActionLock={acquireActionLock} onSaved={()=>{saved();void refresh()}}/>:undefined}/>;
}
