"use client";
/** PAP-2816: native authenticated Accounts review. The flag and fixture ID
 * originate on the server. Other Centers retain the ordinary pilot module. */
import {useEffect,useState} from "react";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {RecordState,TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {surfaceSession,adapterError,type CenterSource} from "@/lib/workspace-adapters/session";
import {PERSON_ACCOUNT_M1B_CENTER} from "@/lib/bo-person-account-read-contract";
import {AfterschoolAccounts} from "./AfterschoolAccounts";
import {PersonAccountWorkspace,type HostedAccountReview} from "./PersonAccountWorkspace";
import {isAccountPiiStageLocation} from "./account-pii-m1-fixture";
import {loadPersonAccountReview,loadPersonAccountReviewDetail} from "./person-account-m1b-reader";
import {fromPersistedAccount,hostedReviewState,previewCreateAccount} from "./person-account-m1b-review";
export function PersonAccountM1BEntry({actorId,fixturePersonId}:{actorId:string;fixturePersonId:string|null}){
 const selection=useBoCenterSelection();
 if(selection?.error)return <RecordState status="denied"/>;
 if(!selection||selection.loading||!selection.selected)return <RecordState status="loading"/>;
 if(!selection.centers.some(c=>c.id===selection.selected))return <RecordState status="denied"/>;
 if(selection.selected!==PERSON_ACCOUNT_M1B_CENTER)return <AfterschoolAccounts/>;
 return <ScopedReview key={actorId+":"+selection.selected+":"+selection.source} actorId={actorId} fixturePersonId={fixturePersonId} source={selection.source??"centers"}/>;
}
function ScopedReview({actorId,fixturePersonId,source}:{actorId:string;fixturePersonId:string|null;source:CenterSource}){
 const [ready,setReady]=useState<{generation:number;review:HostedAccountReview}|null>(null),[denied,setDenied]=useState(false);
 useEffect(()=>{
  const ctl=new AbortController();
  let session:ReturnType<typeof surfaceSession>|undefined,checking=false,generation=0;
  function requireLocation(){
   if(!isAccountPiiStageLocation(location.origin,location.pathname,location.search,location.hash,PERSON_ACCOUNT_M1B_CENTER))throw adapterError(403);
  }
  const check=async()=>{
   if(checking||ctl.signal.aborted)return;checking=true;setReady(null);
   try{
    requireLocation();session??=surfaceSession("BO",location.origin,fetch,{id:PERSON_ACCOUNT_M1B_CENTER,source});
    const active=session;
    const data=await loadPersonAccountReview(active,actorId,fixturePersonId,ctl.signal);
    ctl.signal.throwIfAborted();
    setDenied(false);setReady({generation:++generation,review:{
     state:hostedReviewState(data),canCreate:data.canCreate,
     async detail(personId,signal){requireLocation();return fromPersistedAccount(await loadPersonAccountReviewDetail(active,actorId,personId,signal));},
     async create(request,signal){requireLocation();return previewCreateAccount(active,actorId,fixturePersonId,request,signal);}
    }});
   }catch{if(!ctl.signal.aborted){session?.dispose();session=undefined;setReady(null);setDenied(true);}}
   finally{checking=false;}
  };
  void check();const focus=()=>{void check();};window.addEventListener("focus",focus);
  return()=>{ctl.abort();session?.dispose();window.removeEventListener("focus",focus);};
 },[actorId,fixturePersonId,source]);
 if(denied)return <RecordState status="denied"/>;
 if(!ready)return <RecordState status="loading"/>;
 return <TddPreferencePolicy.Provider value="ephemeral"><PersonAccountWorkspace key={ready.generation} centerId={PERSON_ACCOUNT_M1B_CENTER} hosted={ready.review}/></TddPreferencePolicy.Provider>;
}
