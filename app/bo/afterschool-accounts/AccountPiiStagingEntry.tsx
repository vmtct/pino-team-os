"use client";
/** PAP-2479: attest the existing Center-scoped reads before an isolated synthetic review. */
import {useEffect,useState} from "react";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {RecordState,TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {surfaceSession,adapterError} from "@/lib/workspace-adapters/session";
import {canOpenAfterschoolAccounts} from "./accounts-nav-access";
import {AfterschoolAccounts} from "./AfterschoolAccounts";
import {isAccountPiiStageLocation,type AccountPiiStageScope} from "./account-pii-m1-fixture";
type Ready={key:string;scope:AccountPiiStageScope};
export function AccountPiiStagingEntry({actorId}:{actorId:string}){
 const center=useBoCenterSelection();
 const selected=!center?.loading&&!center?.error&&center?.centers.some(c=>c.id===center.selected)?center.selected:"",source=center?.source??"centers";
 const key=actorId+":"+selected+":"+source;
 const [ready,setReady]=useState<Ready|null>(null),[denied,setDenied]=useState("");
 useEffect(()=>{
  if(!selected)return;
  const ctl=new AbortController();
  let session:ReturnType<typeof surfaceSession>|undefined,checking=false;
  const check=async()=>{
   if(checking||ctl.signal.aborted)return;
   checking=true;
   try{
    if(!isAccountPiiStageLocation(location.origin,location.pathname,location.search,location.hash,selected))throw adapterError(403);
    session??=surfaceSession("BO",location.origin,fetch,{id:selected,source});
    const active=session;
    const actor=await active.refresh(ctl.signal);
    if(actor.userId!==actorId||!active.context.authorize("team.bo.access"))throw adapterError(403);
    if(!await canOpenAfterschoolAccounts(selected,ctl.signal,active.transport))throw adapterError(403);
    const response=await active.transport("/api/bo/identity/afterschool-users/person-options?"+new URLSearchParams({centerId:selected}),{method:"GET",signal:ctl.signal});
    let canOpenPicker=false;
    if(response.ok){
     const body:unknown=await response.json();
     if(body&&typeof body==="object"&&"data" in body&&body.data&&typeof body.data==="object"&&"scopeCenterId" in body.data&&body.data.scopeCenterId===selected&&"items" in body.data&&Array.isArray(body.data.items))canOpenPicker=true;
    }
    const current=await active.refresh(ctl.signal);
    if(current.userId!==actorId||!active.context.authorize("team.bo.access"))throw adapterError(403);
    ctl.signal.throwIfAborted();
    setDenied("");setReady({key,scope:{centerId:selected,canOpenPicker}});
   }catch{if(!ctl.signal.aborted){session?.dispose();session=undefined;setReady(null);setDenied(key);}}
   finally{checking=false;}
  };
  void check();const focus=()=>{void check();};window.addEventListener("focus",focus);
  return()=>{ctl.abort();session?.dispose();window.removeEventListener("focus",focus);};
 },[actorId,selected,source,key]);
 if(center?.error||denied===key)return <RecordState status="denied"/>;
 if(!selected||ready?.key!==key)return <RecordState status="loading"/>;
 return <TddPreferencePolicy.Provider value="ephemeral"><AfterschoolAccounts stagePiiReview={ready.scope}/></TddPreferencePolicy.Provider>;
}
