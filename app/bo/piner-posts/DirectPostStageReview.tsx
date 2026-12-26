"use client";
/** PAP-2472 — same approved native renderer, explicit authenticated synthetic review only. */
import {useEffect,useState} from "react";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {surfaceSession,type CenterSource} from "@/lib/workspace-adapters/session";
import {BoPostsDraftRuntime} from "./BoPostsDraftRuntime";
import {createPostPreviewSession} from "./post-preview-session";
import {postPreviewNavigation} from "./post-preview-navigation";
import {hasPostStagePermissions,isPostStageRead,verifyPostStageRead,POST_STAGE_ORIGIN,POST_STAGE_ROUTE,validPostStageQuery} from "./direct-stage-review";
type Proof={actorId:string;centerId:string;centerSource:CenterSource};
type Ready={session:ReturnType<typeof createPostPreviewSession>;navigation:ReturnType<typeof postPreviewNavigation>};
export function DirectPostStageReview({proof}:{proof:Proof}){
 const center=useBoCenterSelection();
 if(!center||center.error)return <p role="alert">Không thể xác minh cơ sở được phép.</p>;
 if(center.loading)return <p role="status">Đang xác thực cơ sở…</p>;
 if(center.selected!==proof.centerId||center.source!==proof.centerSource||!center.centers.some(c=>c.id===proof.centerId))return <p role="alert">Chọn cơ sở được cấp quyền xem dữ liệu mẫu.</p>;
 return <ScopedReview key={proof.actorId+":"+proof.centerId+":"+proof.centerSource} proof={proof}/>;
}
function ScopedReview({proof}:{proof:Proof}){
 const [ready,setReady]=useState<Ready|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{
  const ctl=new AbortController();
  let fixture:ReturnType<typeof createPostPreviewSession>|undefined;
  let auth:ReturnType<typeof surfaceSession>|undefined;
  void Promise.resolve().then(async()=>{
   if(location.origin!==POST_STAGE_ORIGIN||location.pathname!==POST_STAGE_ROUTE||!validPostStageQuery(new URLSearchParams(location.search),proof.centerId))throw Error("Review route denied");
   // Only existing context/Center and one bounded Post proof; no live rows or persistent journal.
   const read:typeof fetch=(resource,init)=>{
    const url=new URL(String(resource),POST_STAGE_ORIGIN);
    const contextRead=url.origin===POST_STAGE_ORIGIN&&!url.hash&&!url.search&&!url.username&&!url.password&&["/api/bo/context","/api/bo/"+proof.centerSource].includes(url.pathname);
    const postRead=isPostStageRead(url,proof.centerId)&&new Headers(init?.headers).get("x-pino-expected-actor")===proof.actorId;
    if((!contextRead&&!postRead)||(init?.method??"GET")!=="GET"||init?.body!=null)throw Error("Review read denied");
    return fetch(resource,init);
   };
   auth=surfaceSession("BO",location.origin,read,{id:proof.centerId,source:proof.centerSource});
   const principal=await auth.refresh(ctl.signal);
   if(principal.userId!==proof.actorId||!hasPostStagePermissions(principal.permissionKeys))throw Error("Review denied");
   await verifyPostStageRead(principal.userId,proof.centerId,ctl.signal,read);
   const latest=await auth.refresh(ctl.signal);
   if(latest.userId!==proof.actorId||!hasPostStagePermissions(latest.permissionKeys))throw Error("Review denied");
   ctl.signal.throwIfAborted();
   fixture=createPostPreviewSession();
   setReady({session:fixture,navigation:postPreviewNavigation(true)});
  }).catch(()=>{if(!ctl.signal.aborted)setFailed(true);});
  return()=>{ctl.abort();fixture?.dispose();auth?.dispose();};
 },[proof.actorId,proof.centerId,proof.centerSource]);
 if(failed)return <p role="alert">Không thể xác minh quyền xem dữ liệu mẫu.</p>;
 if(!ready)return <p role="status">Đang xác thực quyền xem dữ liệu mẫu…</p>;
 return <TddPreferencePolicy.Provider value="ephemeral"><p role="status">M1 · Dữ liệu mẫu — không ghi dữ liệu thật.</p><BoPostsDraftRuntime session={ready.session} centerLabel="PINO Cần Thơ (mẫu)" previewNavigation={ready.navigation}/></TddPreferencePolicy.Provider>;
}
