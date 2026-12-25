"use client";
/** PAP-2489: tab visibility is capability-backed and render-fenced to the
 * exact current authenticated actor, selected Center and live class record. */
import {useCallback,useLayoutEffect,useMemo,useState} from "react";
import {boChecklistContext,readBoChecklistAdmission} from "@/lib/checklist-bo-admission";
import {browserChecklistPorts} from "@/lib/checklist-configuration-browser";
import type {BoChecklistProof} from "@/lib/checklist-configuration-session";
type RecordIdentity=Readonly<{id:string;centerId:string;version:number}>;
export function useBoChecklistAdmission(actorId:string|undefined,centerId:string,record:RecordIdentity|undefined){
 const [epoch,setEpoch]=useState(0);
 const classId=record?.id,recordCenterId=record?.centerId,version=record?.version;
 const binding=useMemo(()=>{
  const context=boChecklistContext(actorId,centerId,classId,recordCenterId,version,epoch);
  return context?{context,ports:browserChecklistPorts(context),closing:browserChecklistPorts(context,fetch,true)}:null;
 },[actorId,centerId,classId,recordCenterId,version,epoch]);
 const [state,setState]=useState<{binding:NonNullable<typeof binding>;proof:BoChecklistProof}|null>(null);
 useLayoutEffect(()=>{
  if(!binding)return;
  const controller=new AbortController();
  void readBoChecklistAdmission(binding.context,binding.ports,controller.signal).then(proof=>{
   if(!controller.signal.aborted)setState({binding,proof});
  }).catch(()=>{/* fail closed: no tab and no fixture fallback */});
  return()=>controller.abort();
 },[binding]);
 const refresh=useCallback(()=>setEpoch(v=>v+1),[]);
 return binding&&state?.binding===binding?{proof:state.proof,ports:binding.ports,closing:binding.closing,refresh}:null;
}
