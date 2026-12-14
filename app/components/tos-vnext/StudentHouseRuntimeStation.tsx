"use client";
/** PAP-2768: optional native Station composition, with the real Station frame and card.
 * The admitted host owns the lifetime of the controller. Do not mount by query or UI flag. */
import {useEffect,useSyncExternalStore} from "react";
import {TosVNextStation} from "./TosVNextStation";
import {stationRuntimeGiftTurn} from "@/lib/pap2768-student-house-runtime-session";
import type {RuntimeGiftController} from "@/lib/pap2768-student-house-runtime-controller";

type StationProps=Parameters<typeof TosVNextStation>[0];
export function StudentHouseRuntimeStation({host,controller}:{host:Omit<StationProps,"giftAdapter">;controller:RuntimeGiftController}){
 const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot);
 const admitted=host.centerId===state.admission.centerId&&host.authorizedCenterIds.includes(state.admission.centerId);
 useEffect(()=>{
  if(!admitted)return;
  void controller.refresh();
  const timer=window.setInterval(()=>void controller.refresh(),2000);
  return()=>window.clearInterval(timer);
 },[controller,admitted]);
 const turn=admitted?stationRuntimeGiftTurn(state):null;
 return <TosVNextStation {...host} giftAdapter={turn?{turn,canChoose:true,submit:controller.submit}:undefined}/>;
}
