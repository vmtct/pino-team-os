"use client";
/** PAP-2477: surface-neutral, scoped read proof for the isolated Bill fixture. */
import {useEffect,useState} from "react";
import {surfaceSession,adapterError} from "@/lib/workspace-adapters/session";
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {TddRegistry,type FieldSchema,type ModuleRow,type TableQuery,type ApprovalVerifier} from "@/lib/workspace-schema";
import type {SurfaceDefinition,SurfaceProvider} from "@/lib/workspace-adapters/contracts";
import {billPiiStageLocation} from "./bill-pii-stage-route";
import {makeReady} from "./bill-pii-m1-ready";
type Binding<F extends readonly FieldSchema[]>={definition:SurfaceDefinition<F>;query:TableQuery<F>;provider:SurfaceProvider<F>;row:ModuleRow<F>;verify?:ApprovalVerifier};
export function useBillStage<F extends readonly FieldSchema[]>(actorId:string,surface:"BO"|"HO",binding:Binding<F>,center?:{id:string;source:"centers"|"workforce/planning/bootstrap"}){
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
