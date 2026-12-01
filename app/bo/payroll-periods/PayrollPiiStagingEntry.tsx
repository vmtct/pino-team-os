"use client";
/** PAP-2481: actual native Payroll descendants receive only the isolated read port
 * after the current authenticated BO actor and selected Center prove scoped reads. */
import {useEffect,useState,type ReactNode} from "react";
import {usePathname,useSearchParams} from "next/navigation";
import {useBoCenterSelection} from "@/app/bo/components/registration/BoCenterSelection";
import {RecordState,TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {surfaceSession,adapterError} from "@/lib/workspace-adapters/session";
import {createPayrollPiiM1Fixture,type PayrollPiiReviewPort} from "@/lib/payroll-pii-m1-fixture";
import {parsePayrollPiiStageLocation} from "@/lib/payroll-pii-stage-route";
import {createPayrollPiiStageFence,verifyPayrollPiiStageRead} from "@/lib/payroll-pii-stage-proof";
import {PayrollPiiReviewProvider} from "./PayrollPiiReviewContext";
export function PayrollPiiStagingEntry({actorId,children}:{actorId:string;children:ReactNode}){
 const scope=useBoCenterSelection(),path=usePathname(),query=useSearchParams().toString();
 const selected=scope&&!scope.loading&&!scope.error&&scope.centers.some(c=>c.id===scope.selected)?scope.selected:"",source=scope?.source??"centers";
 const key=JSON.stringify([actorId,selected,source,path,query]);
 const [state,setState]=useState<{key:string;port:PayrollPiiReviewPort|null}|null>(null);
 useEffect(()=>{
  if(!selected)return;
  const ctl=new AbortController();
  const isCurrentRoute=()=>{const url=new URL(location.href);return url.pathname===path&&url.searchParams.toString()===query&&parsePayrollPiiStageLocation(url,selected)!==null;};
  let active:ReturnType<typeof surfaceSession>|undefined,port:PayrollPiiReviewPort|undefined,checking=false;
  const verify=createPayrollPiiStageFence(async()=>{if(!active)throw adapterError(403);return verifyPayrollPiiStageRead({session:active,actorId,centerId:selected,isCurrentRoute,signal:ctl.signal});},()=>{
   if(!ctl.signal.aborted){setState({key,port:null});ctl.abort();active?.dispose();active=undefined;port=undefined;}
  });
  const check=async()=>{
   if(checking||ctl.signal.aborted)return;
   checking=true;
   try{
    if(!isCurrentRoute())throw adapterError(403);
    active??=surfaceSession("BO",location.origin,fetch,{id:selected,source});
    await verify();
    ctl.signal.throwIfAborted();
    port??=createPayrollPiiM1Fixture("allowed",{centerId:selected,verifyRead:verify});
    setState({key,port});
   }catch{
    if(!ctl.signal.aborted){active?.dispose();active=undefined;port=undefined;setState({key,port:null});}
   }finally{checking=false;}
  };
  void check();
  const recheck=()=>{if(!document.hidden&&!ctl.signal.aborted){setState(null);void check();}};
  window.addEventListener("focus",recheck);window.addEventListener("hashchange",recheck);document.addEventListener("visibilitychange",recheck);
  return()=>{ctl.abort();active?.dispose();window.removeEventListener("focus",recheck);window.removeEventListener("hashchange",recheck);document.removeEventListener("visibilitychange",recheck);};
 },[actorId,selected,source,path,query,key]);
 if(scope?.error||state?.key===key&&state.port===null)return <RecordState status="denied"/>;
 if(!selected||state?.key!==key||!state.port)return <RecordState status="loading"/>;
 return <TddPreferencePolicy.Provider value="ephemeral"><PayrollPiiReviewProvider port={state.port}>{children}</PayrollPiiReviewProvider></TddPreferencePolicy.Provider>;
}
