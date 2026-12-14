"use client";
/** PAP-2768: native Station mount seam. The admitted runtime owns the
 * controller lifetime, simulation port and scene progression.
 * This component never derives authorization from navigation or a QA flag.
 */
import {useEffect,useSyncExternalStore} from "react";
import {TosVNextStation} from "./TosVNextStation";
import type {NativeAsyncGiftController} from "@/lib/pap2768-student-house-native-async-controller";
import {nativeAsyncGiftStationTurn} from "@/lib/pap2768-student-house-native-async-session";

type StationHost=Omit<Parameters<typeof TosVNextStation>[0],"giftAdapter">;
export function StudentHouseNativeAsyncStation({host,controller,operatorAllowed}:{host:StationHost;controller:NativeAsyncGiftController;operatorAllowed:boolean}){
 const state=useSyncExternalStore(controller.subscribe,controller.getSnapshot,controller.getSnapshot);
 const admitted=operatorAllowed&&host.centerId===state.scope.centerId&&host.authorizedCenterIds.includes(state.scope.centerId);
 useEffect(()=>{
  if(!admitted)return;
  void controller.refresh();
  const timer=window.setInterval(()=>void controller.refresh(),2000);
  return()=>window.clearInterval(timer);
 },[controller,admitted]);
 const turn=admitted?nativeAsyncGiftStationTurn(state):null;
 return <TosVNextStation {...host} giftAdapter={turn?{turn,canChoose:true,submit:controller.submit,presentation:"ASYNC_WEARING"}:undefined}/>;
}
