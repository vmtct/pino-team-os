"use client";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import {useEffect,useState} from "react";
import {HoWorkspace} from "@/app/ho/HoWorkspace";
import {SurfaceWorkspace} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import {createHoTddAdapter,type AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import {browserTddNavigation,type AdapterNavigation} from "@/lib/workspace-adapters/navigation";
import {TddRegistry,type Approval} from "@/lib/workspace-schema";
import type {SlotLoaders} from "@/app/components/workspace-renderer/Slots";
import {HoItemCalibration} from "@/app/components/pinoria-item/HoItemCalibration";
import {HoItemCreate} from "./HoItemCreate";
import {ExistingFace} from "./FaceTabs";
import {slotNames} from "./item-client";
import {HoCheckInOverview} from "./HoCheckInOverview";
import {HoItemVariants,HoItemMembers} from "./HoItemRelations";
import {itemDefinition,itemFields,itemProvider,itemQuery,extensionVerifier} from "./schema";
type F=typeof itemFields;
type Ready={adapter:AuthenticatedSurfaceAdapter<F>;navigation:AdapterNavigation<F>};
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
  const ctrl=new AbortController();let adapter:AuthenticatedSurfaceAdapter<F>|null=null;
  const registry=new TddRegistry((approval:Approval,scope)=>extensionVerifier(approval,scope));
  void createHoTddAdapter({registry,definition:itemDefinition,provider:itemProvider},ctrl.signal).then(a=>{
   adapter=a;if(ctrl.signal.aborted){a.dispose();return;}
   setReady({adapter:a,navigation:browserTddNavigation("HO","wardrobe",itemQuery)});
  }).catch(()=>{if(!ctrl.signal.aborted)setError(true)});
  return ()=>{ctrl.abort();adapter?.dispose()};
 },[retry]);
 const content=error?<p role="alert">Không tải được Items. <button onClick={()=>{setError(false);setReady(null);setRetry(x=>x+1)}}>Thử lại</button></p>:
 ready?<section className="ho-pinoria-items" aria-label="Pinoria Items">
  {createOpen&&ready.adapter.context.authorize("pinoria.item.manage")?<HoItemCreate onClose={()=>setCreateOpen(false)} onCreated={()=>{setCreateOpen(false);setGeneration(g=>g+1)}}/>:null}
  <SurfaceWorkspace key={generation} adapter={ready.adapter} navigation={ready.navigation} initialQuery={itemQuery} actionBindings={{openCreate:{kind:"navigation",run:()=>{if(ready.adapter.context.authorize("pinoria.item.manage")&&ready.navigation.read().kind==="table")setCreateOpen(true)}}}} businessLoaders={loaders} drawerReadOnly detailProperties={(properties,context,_principalId,onSaved)=><HoCheckInOverview key={properties.record.id+":"+String(properties.record.revision)} properties={properties} context={context} onSaved={onSaved}/>}/>
 </section>:<p role="status">Đang tải Items được cấp quyền…</p>;
 return <HoWorkspace module="wardrobe" content={content}/>;
}
