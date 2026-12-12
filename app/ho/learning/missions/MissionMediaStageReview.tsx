"use client";
import {useEffect,useState} from "react";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {hoModules,hoRoutes,type HoModule} from "@/lib/ho-system";
import {surfaceSession} from "@/lib/workspace-adapters/session";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {HoMissionsContent,type MissionBoundary} from "./HoMissionsTdd";
import {MissionHeroOverview,MissionMediaReview} from "./MissionMediaReview";
import {createMissionM1Boundary,MISSION_M1_ID} from "./mission-m1-boundary";
const source:BoWorkspaceSource={surface:"ho",ephemeral:true,readOnly:true,modules:hoModules,routeForModule:key=>hoRoutes[key as HoModule]??"/ho/centers",scopeLabel:()=>"",load:async()=>{throw Error("No live business transport in Mission Media review");}};
export function MissionMediaStageReview({actorId,openDetail=false}:{actorId:string;openDetail?:boolean}){
 const [boundary,setBoundary]=useState<MissionBoundary|null>(null),[denied,setDenied]=useState(false);
 useEffect(()=>{
  let active=true;let request:AbortController|undefined;
  const check=()=>{
   request?.abort();const ctl=new AbortController();request=ctl;
   const session=surfaceSession("HO",location.origin);
   void session.refresh(ctl.signal).then(principal=>{
    if(!active||ctl.signal.aborted)return;
    if(principal.userId!==actorId||!session.context.authorize("catalog.learning.view")||!session.context.authorize("learning.mission.manage"))throw Error("Denied");
    setBoundary(previous=>previous??createMissionM1Boundary(openDetail?MISSION_M1_ID:undefined,{userId:actorId,permissionKeys:["catalog.learning.view","learning.mission.manage"]},true));setDenied(false);
   }).catch(()=>{if(active&&!ctl.signal.aborted){setBoundary(null);setDenied(true);}}).finally(()=>session.dispose());
  };
  const visibility=()=>{if(document.visibilityState==="visible")check();};
  check();window.addEventListener("focus",check);document.addEventListener("visibilitychange",visibility);
  return()=>{active=false;request?.abort();window.removeEventListener("focus",check);document.removeEventListener("visibilitychange",visibility);};
 },[actorId,openDetail]);
 if(!boundary)return <p role={denied?"alert":"status"}>{denied?"Không xác minh được quyền xem Media mẫu.":"Đang xác thực quyền xem Media mẫu…"}</p>;
 return <TddPreferencePolicy.Provider value="ephemeral"><BoRegistrationWorkspace source={source} moduleKey="missions" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<HoMissionsContent boundary={boundary} detailOverview={(row,context)=>row.id===MISSION_M1_ID&&context.authorize("catalog.learning.view")&&boundary.mediaReview?<MissionHeroOverview key={row.id} store={boundary.mediaReview} canManage={context.authorize("learning.mission.manage")}/>:null} detailApprovedExtension={(row,context,tab)=>tab==="media"&&row.id===MISSION_M1_ID&&context.authorize("catalog.learning.view")&&boundary.mediaReview?<MissionMediaReview key={row.id} store={boundary.mediaReview} canManage={context.authorize("learning.mission.manage")}/>:null}/>}/></TddPreferencePolicy.Provider>;
}
