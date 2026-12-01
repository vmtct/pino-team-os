"use client";
/** PAP-2487/PAP-2480: existing authenticated scoped proof before ephemeral Guest fixture. */
import {useEffect,useState} from "react";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {RecordState,TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {surfaceSession,adapterError} from "@/lib/workspace-adapters/session";
import {bindSurface} from "@/lib/workspace-adapters/adapter";
import {TddRegistry} from "@/lib/workspace-schema";
import {BoMyTimeGuests} from "./BoMyTimeGuests";
import {createGuestPiiFixture,guestCenterLabel} from "./guest-pii-m1-fixture";
import {definition,READ,EDIT,CREATE,queryDefault} from "./schema";
import {guestProvider} from "./provider";
type Ready={key:string;fixture:ReturnType<typeof createGuestPiiFixture>};
export function GuestPiiStagingEntry({actorId}:{actorId:string}){
 const center=useBoCenterSelection();
 const selected=!center?.loading&&!center?.error&&center?.centers.some(c=>c.id===center.selected)?center.selected:"",source=center?.source??"centers";
 const key=actorId+":"+selected+":"+source;
 const [ready,setReady]=useState<Ready|null>(null),[denied,setDenied]=useState("");
 useEffect(()=>{
  if(!selected)return;
  const ctl=new AbortController();
  let session:ReturnType<typeof surfaceSession>|undefined;
  let checking=false;
  const check=async()=>{
   if(checking||ctl.signal.aborted)return;
   checking=true;
   try{
    if(location.origin!=="https://bo.staging.pinohouse.art"||location.pathname!=="/bo/guests"||location.hash||location.search)throw adapterError(403);
    session??=surfaceSession("BO",location.origin,fetch,{id:selected,source});
    const active=session;
    const actor=await active.refresh(ctl.signal);
    if(actor.userId!==actorId||!active.context.authorize(READ))throw adapterError(403);
    const adapter=await bindSurface(active,{registry:new TddRegistry(),definition:{...definition,capabilities:{read:READ,edit:EDIT,history:"access.audit.view"}},provider:guestProvider()},ctl.signal);
    // Prove the same existing feature/Center read; never mount returned real rows.
    await adapter.list(queryDefault,ctl.signal);
    const current=await active.refresh(ctl.signal);
    if(current.userId!==actorId||!active.context.authorize(READ))throw adapterError(403);
    ctl.signal.throwIfAborted();
    setDenied("");
    setReady(previous=>previous?.key===key?previous:{key,fixture:createGuestPiiFixture({centerId:selected,authorize:permission=>active.context.authorize(permission)})});
   }catch{
    if(!ctl.signal.aborted){session?.dispose();session=undefined;setReady(null);setDenied(key);}
   }finally{checking=false;}
  };
  void check();
  const focus=()=>{void check();};
  window.addEventListener("focus",focus);
  return ()=>{ctl.abort();session?.dispose();window.removeEventListener("focus",focus);};
 },[actorId,selected,source,key]);
 if(center?.error||denied===key)return <RecordState status="denied"/>;
 if(!selected||ready?.key!==key)return <RecordState status="loading"/>;
 const f=ready.fixture;
 return <TddPreferencePolicy.Provider value="ephemeral"><BoMyTimeGuests key={key} context={f.context} centerLabel={guestCenterLabel} initialRows={f.initialRows} port={f.port} guardianPreview={f.guardianPreview} canCreateNow={()=>f.context.authorize(CREATE)}/></TddPreferencePolicy.Provider>;
}
