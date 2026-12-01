"use client";
/** PAP-2337 / PNR-APP-HUB — same native BO product UI, fixture session only. */
import {useEffect,useState} from "react";
import {BoPostsDraftRuntime} from "@/app/bo/piner-posts/BoPostsDraftRuntime";
import {createPostPreviewSession} from "@/app/bo/piner-posts/post-preview-session";
import {postPreviewNavigation} from "@/app/bo/piner-posts/post-preview-navigation";
import {canonicalBoPostReview} from "@/app/bo/piner-posts/post-preview-query";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
export function BoPostSubmitShell(){
 const [preview,setPreview]=useState<{session:ReturnType<typeof createPostPreviewSession>;navigation:ReturnType<typeof postPreviewNavigation>}|null>(null);
 useEffect(()=>{
  if(!canonicalBoPostReview(location.origin,self.origin,location.pathname,location.search))return;
  let cancelled=false;
  let session:ReturnType<typeof createPostPreviewSession>|undefined;
  queueMicrotask(()=>{
   if(cancelled)return;
   session=createPostPreviewSession();
   const navigation=postPreviewNavigation();
   setPreview({session,navigation});
  });
  return()=>{cancelled=true;session?.dispose();};
 },[]);
 return preview?<TddPreferencePolicy.Provider value="ephemeral"><BoPostsDraftRuntime session={preview.session} centerLabel="PINO Cần Thơ (mẫu)" previewNavigation={preview.navigation}/></TddPreferencePolicy.Provider>:null;
}
