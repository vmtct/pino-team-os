"use client";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import {useEffect,useState} from "react";
import {HoWorkspace} from "@/app/ho/HoWorkspace";
import {SurfaceWorkspace} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import {openItemReadOnlyWorkspace} from "./item-tag-readonly-live"; import {ItemTagReadOnlyPresentation,ItemTagReadOnlyLabels,itemTagVisualizationQuery} from "./ItemTagReadOnlyPresentation";


import type {SlotLoaders} from "@/app/components/workspace-renderer/Slots";
import {HoItemCalibration} from "@/app/components/pinoria-item/HoItemCalibration";
import {HoItemCreate} from "./HoItemCreate";
import {ExistingFace} from "./FaceTabs";
import {slotNames} from "./item-client";
import {HoCheckInOverview} from "./HoCheckInOverview";
import {HoItemVariants,HoItemMembers} from "./HoItemRelations";
import {itemQuery} from "./schema";

type Ready=Awaited<ReturnType<typeof openItemReadOnlyWorkspace>>;
const loaders:SlotLoaders={
 "pinoria.item.calibration":async (_slot,record,context)=>{
   const canManage=context.authorize("pinoria.item.manage");
   const calibration=<HoItemCalibration key={record.id} itemId={record.id} canManage={canManage}/>;
   return record.slot===slotNames.FACE?<ExistingFace key={record.id+":"+record.revision} itemId={record.id} canManage={canManage}>{onChange=><HoItemCalibration key={record.id} itemId={record.id} canManage={canManage} onChange={onChange}/>}</ExistingFace>:calibration;
 },
 "pinoria.item.variants":async (_slot,record,context)=><HoItemVariants key={record.id} itemId={record.id} canManage={context.authorize("pinoria.item.manage")}/>,
 "pinoria.item.members":async (_slot,record,context)=><HoItemMembers key={record.id} itemId={record.id} canManage={context.authorize("pinoria.item.manage")}/>
};
/** PAP-1253: TDD owns Table/Drawer/Detail. S2 business tabs own only the tab interior. */
export function HoItemsTdd(){
 const [ready,setReady]=useState<Ready|null>(null),[error,setError]=useState(false),[retry,setRetry]=useState(0),[generation,setGeneration]=useState(0),[createOpen,setCreateOpen]=useState(false);
 useEffect(()=>{
  const ctrl=new AbortController();let workspace:Ready|null=null;

  void openItemReadOnlyWorkspace(ctrl.signal).then(a=>{
   workspace=a;if(ctrl.signal.aborted){a.dispose();return;}
   setReady(a);
  }).catch(()=>{if(!ctrl.signal.aborted)setError(true)});
  return ()=>{ctrl.abort();workspace?.dispose()};
 },[retry]);
 const content=error?<p role="alert">Không tải được Items. <button onClick={()=>{setError(false);setReady(null);setRetry(x=>x+1)}}>Thử lại</button></p>:
 ready?<section className="ho-pinoria-items" aria-label="Pinoria Items">
  {createOpen&&ready.adapter.context.authorize("pinoria.item.manage")?<HoItemCreate onClose={()=>setCreateOpen(false)} onCreated={()=>{setCreateOpen(false);setGeneration(g=>g+1)}}/>:null}
  {ready.kind==="tag"?<ItemTagReadOnlyPresentation key={generation} adapter={ready.adapter} navigation={ready.navigation} initialQuery={itemTagVisualizationQuery} stateFor={ready.stateFor} actionBindings={{openCreate:{kind:"navigation",run:()=>{if(ready.adapter.context.authorize("pinoria.item.manage")&&ready.navigation.read().kind==="table")setCreateOpen(true)}}}} businessLoaders={loaders} drawerReadOnly detailProperties={(properties,context,_principalId,onSaved)=><HoCheckInOverview key={properties.record.id+":"+String(properties.record.revision)} properties={properties} context={context} onSaved={onSaved} renderReadOnlyValue={(record,field)=>field.key==="globalTagIds"?<ItemTagReadOnlyLabels state={context.authorize("global_tag.definition.view")?ready.stateFor(record.id,record.globalTagIds):{kind:"denied"}}/>:undefined}/>}/>:<SurfaceWorkspace key={generation} adapter={ready.adapter} navigation={ready.navigation} initialQuery={itemQuery} actionBindings={{openCreate:{kind:"navigation",run:()=>{if(ready.adapter.context.authorize("pinoria.item.manage")&&ready.navigation.read().kind==="table")setCreateOpen(true)}}}} businessLoaders={loaders} drawerReadOnly detailProperties={(properties,context,_principalId,onSaved)=><HoCheckInOverview key={properties.record.id+":"+String(properties.record.revision)} properties={properties} context={context} onSaved={onSaved}/>}/>}
 </section>:<p role="status">Đang tải Items được cấp quyền…</p>;
 return <HoWorkspace module="wardrobe" content={content}/>;
}
