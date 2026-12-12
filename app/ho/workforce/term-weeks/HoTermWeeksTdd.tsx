"use client";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import { useEffect, useState } from "react";
import { createHoTddAdapter, type AuthenticatedSurfaceAdapter } from "@/lib/workspace-adapters";
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {hoProductionTermWeeksSession} from "@/lib/ho-m11-terms-session";
import { browserTddNavigation,hoProductionTermWeeksNavigation, type AdapterNavigation } from "@/lib/workspace-adapters/navigation";
import { TddRegistry } from "@/lib/workspace-schema";
import { SurfaceWorkspace } from "@/app/components/workspace-adapters/SurfaceWorkspace";
import { HoWorkspace } from "@/app/ho/HoWorkspace";
import { termWeekDefinition,termWeekFields,termWeekProvider,termWeekQuery,verifyGlobalWeekExtensionApproval } from "./schema";
import { HoGlobalWeekLockEditor } from "./HoGlobalWeekLockEditor";
import { HoGlobalWeekCreate } from "./HoGlobalWeekCreate";
import { HoGlobalWeekUpdateEditor } from "./HoGlobalWeekUpdateEditor";
type F=typeof termWeekFields;
type Ready={adapter:AuthenticatedSurfaceAdapter<F>;navigation:AdapterNavigation<F>};
export function HoTermWeeksTdd({productionActor,productionAccessReadOnly=false}:{productionActor?:string;productionAccessReadOnly?:boolean}={}){
  const [ready,setReady]=useState<Ready|null>(null);
  const [error,setError]=useState(false);
  const [retry,setRetry]=useState(0);
  const [refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    let adapter:AuthenticatedSurfaceAdapter<F>|null=null;
    const session=productionActor?hoProductionTermWeeksSession(productionActor,undefined):null;
    const opts={registry:new TddRegistry(verifyGlobalWeekExtensionApproval),definition:termWeekDefinition,provider:termWeekProvider};
    void (session?bindSurface(session,opts,controller.signal):createHoTddAdapter({registry:new TddRegistry(verifyGlobalWeekExtensionApproval),definition:termWeekDefinition,provider:termWeekProvider},controller.signal)).then(result=>{
      adapter=result;
      if(controller.signal.aborted){result.dispose();return;}
      const navigation=session?hoProductionTermWeeksNavigation(termWeekQuery):browserTddNavigation("HO","termWeeks",termWeekQuery);
      setReady({adapter:result,navigation});
    }).catch(()=>{
      if(!controller.signal.aborted)setError(true);
    });
    return ()=>{controller.abort();adapter?.dispose();session?.dispose();};
  },[retry,productionActor]);
  const content=error
    ? <p role="alert">Không tải được Global TermWeek. <button type="button" onClick={()=>{
      setReady(null);setError(false);setRetry(v=>v+1);
    }}>Thử lại</button></p>
    :ready
      ?<div data-testid="ho-global-termweeks-tdd">
        {productionActor?<div><button type="button" className="primary-btn" disabled>{"T\u1ea1o tu\u1ea7n"}</button><p role="note">{"Ch\u1ec9 \u0111\u1ecdc: t\u1ea1o, s\u1eeda v\u00e0 kh\u00f3a tu\u1ea7n ch\u01b0a kh\u1ea3 d\u1ee5ng."}</p></div>:<HoGlobalWeekCreate authorized={ready.adapter.context.authorize("operating_cycle.global_week.manage")} onVerified={()=>setRefresh(n=>n+1)}/> }
        <SurfaceWorkspace key={refresh} adapter={ready.adapter} navigation={ready.navigation} initialQuery={termWeekQuery}
          detailApprovedExtension={(row,context,activeTab,_principalId,onSaved)=>
            productionActor?<p role="note">{"Thao t\u00e1c n\u00e0y ch\u01b0a kh\u1ea3 d\u1ee5ng."}</p>:activeTab==="registration-lock"
              ? <HoGlobalWeekLockEditor key={row.id} termWeekId={row.id}
                authorized={context.authorize("operating_cycle.global_week.lock")} onSaved={onSaved} />
              : activeTab==="metadata-edit"
                ? <HoGlobalWeekUpdateEditor key={row.id} termWeekId={row.id}
                  authorized={context.authorize("operating_cycle.global_week.manage")} onSaved={onSaved} />
                : null}
        />
      </div>
      :<p role="status">Đang tải Global TermWeek…</p>;
  return <HoWorkspace module="termWeeks" productionReadOnly={Boolean(productionActor)} productionAccessReadOnly={productionAccessReadOnly} content={content}/>;
}
