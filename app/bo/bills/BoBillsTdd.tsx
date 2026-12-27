"use client";
import { BoTablePending } from "../components/registration/BoTablePending";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import {useEffect,useState} from "react";
import {BoRegistrationWorkspace} from "../components/registration/BoRegistrationWorkspace";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {useBoStagingUser} from "../components/registration/BoRuntimeBoundary";
import {unifiedBoWorkspaceSource} from "../architecture/bo-unified-workspace-source";
import {useBillRelationDrawer,type ReviewTargetResolver} from "./BillRelationWorkspace";
import {SurfaceWorkspace} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import {createBoTddAdapter,type AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import {TddRegistry} from "@/lib/workspace-schema";
import {browserTddNavigation,type AdapterNavigation} from "@/lib/workspace-adapters/navigation";
import {billError} from "@/lib/bo-bills-api";
import {billFields,billDefinition,billQuery,issuedBillProvider,bindIssuedBillSource} from "./schema";
import type {BillRelations} from "./issued-bill-provider";


type F=typeof billFields;
type Ready={adapter:AuthenticatedSurfaceAdapter<F>;navigation:AdapterNavigation<F>;lookup?:(id:string,detail?:boolean)=>BillRelations|undefined;reviewTarget?:ReviewTargetResolver};
export const boBillWorkspaceSource={...unifiedBoWorkspaceSource,modules:{...unifiedBoWorkspaceSource.modules,bills:{label:"Bills",group:"SCHOOL",fields:billFields.map(f=>({key:f.key,label:f.label,type:f.type,icon:f.icon,w:f.width,readonly:true}))}}};
/** PAP-2942 — read-only native TDD; no authoring bindings. */
export function BoBillsSurface({ready}:{ready:Ready}){
 const {render,overlay,showingDetail}=useBillRelationDrawer(ready.adapter,ready.lookup,ready.navigation,ready.reviewTarget);
 if(showingDetail)return overlay;
 return <><SurfaceWorkspace adapter={ready.adapter} navigation={ready.navigation} initialQuery={billQuery} renderReadOnlyCell={render} renderReadOnlyProperty={render}/>{overlay}</>;
}
export function BoBillsTdd(){
 const center=useBoCenterSelection(),user=useBoStagingUser();
 const selected=center?.selected??"";
 return <BoRegistrationWorkspace source={boBillWorkspaceSource} moduleKey="bills" currentUser={{displayName:user?.displayName??null}} content={
  center?.loading&&!center.error?<BoTablePending/>:center&&!center.loading&&!center.error&&selected?<BillsAtCenter key={selected} centerId={selected} centerSource={center.source} centerLabel={center.centers.find(c=>c.id===selected)?.displayName}/>:center?.error?<p role="alert">{center.error}</p>:<p role="status">Chọn cơ sở để xem Bills.</p>
 }/>;
}
function BillsAtCenter({centerId,centerSource,centerLabel}:{centerId:string;centerSource:"centers"|"workforce/planning/bootstrap";centerLabel?:string}){
 const [ready,setReady]=useState<Ready|null>(null),[error,setError]=useState(""),[revision,setRevision]=useState(0);
 useEffect(()=>{const ctl=new AbortController();let bound:AuthenticatedSurfaceAdapter<F>|null=null;
  void createBoTddAdapter({registry:new TddRegistry(),definition:billDefinition,provider:issuedBillProvider,centerId:centerId,centerSource},ctl.signal).then(async adapter=>{bound=adapter;if(ctl.signal.aborted){adapter.dispose();return;}const source=bindIssuedBillSource(adapter.scope,centerLabel);const navigation=browserTddNavigation("BO","bills",billQuery); const url=new URL(window.location.href);let selected=navigation.read();if(selected.recordId){await adapter.list(billQuery,ctl.signal);ctl.signal.throwIfAborted();const canonical=source.resolveAlias(selected.recordId);if(canonical&&canonical!==selected.recordId){selected={...selected,recordId:canonical};navigation.change(selected,true);}}if(url.searchParams.getAll("view").length===1&&url.searchParams.get("view")==="detail"&&selected.recordId){url.searchParams.delete("view");history.replaceState(history.state,"",url.pathname+url.search+url.hash);navigation.change({...selected,kind:"detail"},true);}setReady({adapter,navigation,lookup:source.lookup});}).catch(e=>{if(!ctl.signal.aborted)setError(billError(e));});
  return()=>{ctl.abort();bound?.dispose();};
 },[centerId,centerSource,centerLabel,revision]);
 const refresh=()=>{setReady(null);setError("");setRevision(n=>n+1);};
 return <section aria-label="Bills tại Center">
  {error?<p role="alert">{error} <button type="button" className="secondary-btn" onClick={refresh}>Thử lại</button></p>:ready?<BoBillsSurface ready={ready}/>:<BoTablePending/>}
 </section>;
}
