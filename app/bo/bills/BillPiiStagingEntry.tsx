"use client";
/** PAP-2477: real scoped Bill read proof precedes mounting synthetic data, never financial writes. */
import {useEffect,useState} from "react";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "../components/registration/BoRegistrationWorkspace";
import {RecordState,TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {surfaceSession,adapterError} from "@/lib/workspace-adapters/session";
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {TddRegistry,type FieldSchema,type ModuleRow,type TableQuery,type ApprovalVerifier} from "@/lib/workspace-schema";
import type {SurfaceDefinition,SurfaceProvider} from "@/lib/workspace-adapters/contracts";
import {createBillPiiM1Fixture} from "@/lib/bill-pii-m1-fixture";
import {billPiiStageLocation} from "@/lib/bill-pii-stage-route";
import {makeReady} from "@/lib/bill-pii-m1-ready";
import {BoBillsSurface,boBillWorkspaceSource} from "./BoBillsTdd";
import {HoBillsSurface} from "@/app/ho/billing/bills/HoBillsTdd";
import {billDefinition as boDefinition,billQuery as boQuery,billProvider as boProvider} from "./schema";
import {billDefinition as hoDefinition,billQuery as hoQuery,billProvider as hoProvider,verifyBillExtension} from "@/app/ho/billing/bills/schema";
import {HoWorkspace} from "@/app/ho/HoWorkspace";
type Binding<F extends readonly FieldSchema[]>={definition:SurfaceDefinition<F>;query:TableQuery<F>;provider:SurfaceProvider<F>;row:ModuleRow<F>;verify?:ApprovalVerifier};
function useBillStage<F extends readonly FieldSchema[]>(actorId:string,surface:"BO"|"HO",binding:Binding<F>,center?:{id:string;source:"centers"|"workforce/planning/bootstrap"}){
 const centerId=center?.id,centerSource=center?.source,key=actorId+":"+surface+":"+centerId+":"+centerSource;
 const [state,setState]=useState<{key:string;ready:ReturnType<typeof makeReady<F>>}|null>(null),[denied,setDenied]=useState("");
 useEffect(()=>{
  if(surface==="BO"&&(!centerId||!centerSource))return;
  const ctl=new AbortController();let session:ReturnType<typeof surfaceSession>|undefined,checking=false,ready:ReturnType<typeof makeReady<F>>|undefined;
  const check=async()=>{
   if(checking||ctl.signal.aborted)return;checking=true;
   try{
    if(!billPiiStageLocation(surface,location.origin,location.pathname,location.search,location.hash,centerId))throw adapterError(403);
    if(!session){
     session=surfaceSession(surface,location.origin,fetch,centerId&&centerSource?{id:centerId,source:centerSource}:undefined);
     const active=session;
     const live=await bindSurface(active,{registry:new TddRegistry(binding.verify),definition:binding.definition,provider:binding.provider},ctl.signal);
     const verifyRead=async(signal:AbortSignal)=>{
      const principal=await active.refresh(signal);
      if(principal.userId!==actorId||live.userId!==actorId||!active.context.authorize(binding.definition.capabilities.read))throw adapterError(403);
      await live.list(binding.query,signal); // existing Core-scoped proof only; no returned real row is rendered.
      const current=await active.refresh(signal);
      if(current.userId!==actorId||!active.context.authorize(binding.definition.capabilities.read))throw adapterError(403);
     };
     await verifyRead(ctl.signal);
     ready=makeReady(binding.definition,binding.query,binding.row,binding.verify,{scope:active.scope,userId:actorId,authorize:p=>active.context.authorize(p),verifyRead});
    }else{
     await ready?.adapter.list(binding.query,ctl.signal);
    }
    ctl.signal.throwIfAborted();if(!ready)throw adapterError(403);
    setDenied("");setState({key,ready});
   }catch{if(!ctl.signal.aborted){session?.dispose();session=undefined;ready=undefined;setState(null);setDenied(key);}}
   finally{checking=false;}
  };
  void check();const focus=()=>{void check();};window.addEventListener("focus",focus);
  return()=>{ctl.abort();session?.dispose();window.removeEventListener("focus",focus);};
 },[actorId,surface,centerId,centerSource,key,binding]);
 return {ready:state?.key===key?state.ready:null,denied:denied===key};
}
const boSource:BoWorkspaceSource={...boBillWorkspaceSource,ephemeral:true,readOnly:true,scopeLabel:()=>"M1 · Dữ liệu mẫu chỉ đọc",load:async()=>{throw Error("No live fixture transport");}};
export function BoBillPiiStagingEntry({actorId}:{actorId:string}){
 const selection=useBoCenterSelection();
 const selected=!selection?.loading&&!selection?.error&&selection?.centers.some(c=>c.id===selection.selected)?selection.selected:"";
 const [binding]=useState(()=>({definition:boDefinition,query:boQuery,provider:boProvider,row:createBillPiiM1Fixture().bo}));
 const state=useBillStage(actorId,"BO",binding,selected?{id:selected,source:selection!.source}:undefined);
 return <TddPreferencePolicy.Provider value="ephemeral"><BoRegistrationWorkspace source={boSource} moduleKey="bills" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<section aria-label="Bills tại Center">{selection?.error||state.denied?<RecordState status="denied"/>:state.ready?<BoBillsSurface ready={state.ready}/>:<RecordState status="loading"/>}</section>}/></TddPreferencePolicy.Provider>;
}
export function HoBillPiiStagingEntry({actorId}:{actorId:string}){
 const [fixture]=useState(createBillPiiM1Fixture);
 const [binding]=useState(()=>({definition:hoDefinition,query:hoQuery,provider:hoProvider,row:fixture.ho,verify:verifyBillExtension}));
 const [preview]=useState(()=>({bill:fixture.bill,studentLabel:fixture.studentLabel}));
 const state=useBillStage(actorId,"HO",binding);
 return <TddPreferencePolicy.Provider value="ephemeral"><HoWorkspace module="bills" content={<section aria-label="Bills">{state.denied?<RecordState status="denied"/>:state.ready?<HoBillsSurface ready={state.ready} localPreview={preview} onSaved={()=>{}}/>:<RecordState status="loading"/>}</section>}/></TddPreferencePolicy.Provider>;
}
