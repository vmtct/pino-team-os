"use client";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import {useEffect,useState} from "react";
import {BoRegistrationWorkspace} from "../components/registration/BoRegistrationWorkspace";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {useBoStagingUser} from "../components/registration/BoRuntimeBoundary";
import {unifiedBoWorkspaceSource} from "../architecture/bo-unified-workspace-source";
import {SurfaceWorkspace} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import {createBoTddAdapter,type AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import {TddRegistry} from "@/lib/workspace-schema";
import {browserTddNavigation,boProductionSchoolNavigation,type AdapterNavigation} from "@/lib/workspace-adapters/navigation";
import {boProductionSchoolSession} from "@/lib/workspace-adapters/session";
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {billError} from "@/lib/bo-bills-api";
import {billFields,billDefinition,billProvider,billQuery} from "./schema";
import {BillDraftEditor} from "./BillDraftEditor";

type F=typeof billFields;
type Ready={adapter:AuthenticatedSurfaceAdapter<F>;navigation:AdapterNavigation<F>};
export const boBillWorkspaceSource={...unifiedBoWorkspaceSource,modules:{...unifiedBoWorkspaceSource.modules,bills:{label:"Bills",group:"TÀI CHÍNH",fields:billFields.map(f=>({key:f.key,label:f.label,type:f.type,icon:f.icon,w:f.width,readonly:true}))}}};
export function BoBillsSurface({ready,onCreate,onEdit}:{ready:Ready;onCreate?:()=>void;onEdit?:(id:string)=>void}){
 return <SurfaceWorkspace adapter={ready.adapter} navigation={ready.navigation} initialQuery={billQuery}
  actionBindings={onCreate?{"bill.create":{kind:"navigation",run:onCreate}}:undefined}
  detailOverview={row=>row.status==="Bản nháp"&&onEdit&&ready.adapter.context.authorize("billing.manage")?<button className="primary-btn" type="button" onClick={()=>onEdit(row.id)}>Sửa Draft / Phát hành</button>:null}/>;
}
export function BoBillsTdd({productionRead=false}:{productionRead?:boolean}={}){
 const center=useBoCenterSelection(),user=useBoStagingUser();
 const selected=center?.selected??"";
 return <BoRegistrationWorkspace source={boBillWorkspaceSource} moduleKey="bills" currentUser={{displayName:user?.displayName??null}} content={
  center&&!center.loading&&!center.error&&selected?<BillsAtCenter key={selected} centerId={selected} centerSource={center.source} productionRead={productionRead}/>:<p role={center?.error?"alert":"status"}>{center?.error||"Chọn cơ sở để xem Bills."}</p>
 }/>;
}
function BillsAtCenter({centerId,centerSource,productionRead}:{centerId:string;centerSource:"centers"|"workforce/planning/bootstrap";productionRead:boolean}){
 const [ready,setReady]=useState<Ready|null>(null),[error,setError]=useState(""),[revision,setRevision]=useState(0),[editor,setEditor]=useState<{id?:string}|null>(null);
 useEffect(()=>{const ctl=new AbortController();let bound:AuthenticatedSurfaceAdapter<F>|null=null;
  const options={registry:new TddRegistry(),definition:billDefinition,provider:billProvider,centerId:centerId,centerSource};
  const load=async()=>{
   if(!productionRead)return createBoTddAdapter({registry:new TddRegistry(),definition:billDefinition,provider:billProvider,centerId:centerId,centerSource},ctl.signal);
   const session=boProductionSchoolSession("bills",undefined,fetch,{id:centerId,source:centerSource});
   try{return await bindSurface(session,{...options,provider:{...billProvider,detail:(id,scope,fetcher,signal)=>billProvider.detail(id,scope,(input,init)=>{const u=new URL(String(input),location.origin);if(u.pathname.startsWith("/api/bo/billing/bills/")){u.searchParams.set("centerId",centerId);u.searchParams.set("draftId",id);}return fetcher(u,init);},signal)}},ctl.signal);}catch(e){session.dispose();throw e;}
  };
  void load().then(adapter=>{bound=adapter;if(ctl.signal.aborted){adapter.dispose();return;}setReady({adapter,navigation:productionRead?boProductionSchoolNavigation("bills",billQuery):browserTddNavigation("BO","bills",billQuery)});}).catch(e=>{if(!ctl.signal.aborted)setError(billError(e));});
  return()=>{ctl.abort();bound?.dispose();};
 },[centerId,centerSource,revision,productionRead]);
 const refresh=()=>{setReady(null);setError("");setRevision(n=>n+1);};
 return <section aria-label="Bills tại Center">
  {error?<p role="alert">{error} <button type="button" className="secondary-btn" onClick={refresh}>Thử lại</button></p>:ready?<><BoBillsSurface ready={ready} onCreate={productionRead?undefined:()=>setEditor({})} onEdit={productionRead?undefined:id=>setEditor({id})}/>
   </>:<p role="status">Đang xác minh quyền và tải Bills…</p>}
  {!productionRead&&editor?<BillDraftEditor centerId={centerId} id={editor.id} onClose={()=>{setEditor(null);refresh();}} onSaved={()=>{}}/>:null}
 </section>;
}
