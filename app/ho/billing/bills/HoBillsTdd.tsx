"use client";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import {useEffect,useState} from "react";
import {createHoTddAdapter,type AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import {hoProductionBillsSession} from "@/lib/workspace-adapters/session";
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {browserTddNavigation,hoProductionBillsNavigation,type AdapterNavigation} from "@/lib/workspace-adapters/navigation";
import {TddRegistry} from "@/lib/workspace-schema";
import {SurfaceWorkspace} from "@/app/components/workspace-adapters/SurfaceWorkspace";
import {HoWorkspace} from "@/app/ho/HoWorkspace";
import {billDefinition,billFields,billProvider,billQuery,verifyBillExtension} from "./schema";
import {BillDomain,type BillLocalPreview} from "./BillDomain";
type F=typeof billFields;
type Ready={adapter:AuthenticatedSurfaceAdapter<F>;navigation:AdapterNavigation<F>};
export function HoBillsSurface({ready,onSaved,localPreview,productionActor}:{ready:Ready;onSaved:()=>void;localPreview?:BillLocalPreview;productionActor?:string}){
 return <SurfaceWorkspace adapter={ready.adapter} navigation={ready.navigation} initialQuery={billQuery}
  detailApprovedExtension={(row,_context,tab)=><BillDomain key={row.id+":"+tab} id={row.id} tab={tab} onSaved={onSaved} localPreview={localPreview} productionActor={productionActor}/>}/>;
}
export function HoBillsTdd({productionActor,productionAccessReadOnly=false}:{productionActor?:string;productionAccessReadOnly?:boolean}={}) {
  const [ready,setReady]=useState<{adapter:AuthenticatedSurfaceAdapter<F>;navigation:AdapterNavigation<F>}|null>(null);
  const [error,setError]=useState("");
  const [retry,setRetry]=useState(0);
  const [revision,setRevision]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();let adapter:AuthenticatedSurfaceAdapter<F>|null=null;
    const options={registry:new TddRegistry(verifyBillExtension),definition:billDefinition,provider:billProvider};
    const session=productionActor?hoProductionBillsSession(undefined,productionActor):null;
    void (session?bindSurface(session,options,controller.signal):createHoTddAdapter({registry:new TddRegistry(verifyBillExtension),definition:billDefinition,provider:billProvider},controller.signal))
      .then(value=>{adapter=value;if(controller.signal.aborted){value.dispose();return;}
        setReady({adapter:value,navigation:productionActor?hoProductionBillsNavigation(billQuery):browserTddNavigation("HO","bills",billQuery)});})
      .catch(()=>{if(!controller.signal.aborted)setError("Không thể xác minh quyền HO Bills.");});
    return ()=>{controller.abort();adapter?.dispose();session?.dispose();};
  },[retry,productionActor]);
  return <HoWorkspace module="bills" productionReadOnly={Boolean(productionActor)} productionAccessReadOnly={productionAccessReadOnly} content={<section aria-label="Bills">
    {error?<p role="alert">{error} <button type="button" className="secondary-btn" onClick={()=>{setError("");setReady(null);setRetry(n=>n+1);}}>Thử lại</button></p>
      :ready?<HoBillsSurface key={revision} ready={ready} productionActor={productionActor} onSaved={()=>setRevision(n=>n+1)}/>
      :<p role="status">Đang xác minh quyền HO…</p>}
  </section>}/>;
}
