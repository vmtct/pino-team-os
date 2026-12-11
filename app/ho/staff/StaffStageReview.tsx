"use client";
/** PAP-2423: review-only UI after real server admission and client recheck. */
import {useEffect,useState} from "react";
import {createHoStaffReviewController,HoStaffReviewContent,type HoStaffReviewController} from "./StaffReviewContent";
import {verifyStaffStageReview} from "./staff-stage-review-client";
import {STAFF_REVIEW_QUERY,staffHoStageSearch} from "./staff-stage-review-route";
import type {StaffStageProof} from "./staff-stage-review-admission.server";
import {staffCombinedM1BProofUrl} from "./staff-combined-m1b-route";
import {staffLocalRouteSearch} from "./staff-local-route-state";
import {NativeStaffEntitlementSample} from "./StaffSurfaceEntitlementSample";
import type {Snapshot,RoleChoice} from "./staff-access-presentation-model";
export function HoStaffStageReview({proof,combined=false}:{proof:Extract<StaffStageProof,{surface:"HO"}>;combined?:boolean}){
 const [ready,setReady]=useState<{actorId:string;controller:HoStaffReviewController}|null>(null),[failed,setFailed]=useState(false);
 useEffect(()=>{
  const ctl=new AbortController();const actorId=proof.actorId;
  const check=async()=>{try{const current=new URL(location.href),url=combined?staffCombinedM1BProofUrl(current):current;if(!url)throw Error("Invalid Staff review navigation");await verifyStaffStageReview({url,proof:{surface:"HO",actorId},signal:ctl.signal});if(!ctl.signal.aborted)setReady(prev=>prev?.actorId===actorId?prev:{actorId,controller:createHoStaffReviewController({combined,readParams:()=>{const q=new URLSearchParams(location.search);if(!combined)q.delete(STAFF_REVIEW_QUERY);return q;},routeSearch:combined?staffLocalRouteSearch:staffHoStageSearch})});}catch{if(!ctl.signal.aborted){setReady(null);setFailed(true);}}};
  void check();const onFocus=()=>{void check();};window.addEventListener("focus",onFocus);return()=>{ctl.abort();window.removeEventListener("focus",onFocus);};
 },[proof.actorId,combined]);
 if(failed)return <p role="alert">Staff review admission unavailable.</p>;
 if(ready?.actorId!==proof.actorId)return <p role="status">Verifying Staff review admission...</p>;
 return <div data-staff-stage-review="ho">{combined?<HoStaffReviewContent controller={ready.controller} localAccessExtension={(snapshot:Snapshot,roles:readonly RoleChoice[])=><NativeStaffEntitlementSample snapshot={snapshot} roles={roles}/>}/>:<HoStaffReviewContent controller={ready.controller}/>}</div>;
}
