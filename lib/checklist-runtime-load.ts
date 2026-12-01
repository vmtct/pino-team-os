"use client";
/** A loaded view is valid only for the current exact binding. Changing either
 * admitted port or the canonical proof creates a new generation before paint.
 * The loader must never synthesize fixture data after a denied request. */
import {useLayoutEffect,useMemo,useState} from "react";
import {parseChecklistRuntimeProof,type ChecklistRuntimeProof,type ChecklistRuntimePorts} from "./checklist-configuration-session";
export type ChecklistLoad<T>=Readonly<{kind:"loading"}|{kind:"error"}|{kind:"ready";value:T}>;
type Loader<T>=(proof:ChecklistRuntimeProof,ports:ChecklistRuntimePorts,signal:AbortSignal)=>Promise<T>;
type Binding<T>=Readonly<{proof:ChecklistRuntimeProof;ports:ChecklistRuntimePorts;load:Loader<T>}>;
type BoundResult<T>=Readonly<{binding:Binding<T>;result:ChecklistLoad<T>}>;
const loading=Object.freeze({kind:"loading"} as const);
export function checklistProofKey(proof:unknown){return JSON.stringify(parseChecklistRuntimeProof(proof));}
export function currentChecklistLoad<T>(binding:object,state:{binding:object;result:ChecklistLoad<T>}|null):ChecklistLoad<T>{
 return state?.binding===binding?state.result:loading;
}
export function useChecklistRuntimeLoad<T>(proofKey:string,ports:ChecklistRuntimePorts,load:Loader<T>):ChecklistLoad<T>{
 const {verify,request}=ports;
 const binding=useMemo<Binding<T>>(()=>({proof:parseChecklistRuntimeProof(JSON.parse(proofKey)),ports:{verify,request},load}),[proofKey,verify,request,load]);
 const [state,setState]=useState<BoundResult<T>|null>(null);
 useLayoutEffect(()=>{
  const controller=new AbortController();let active=true;
  const run=async()=>{
   try{
    const value=await binding.load(binding.proof,binding.ports,controller.signal);
    controller.signal.throwIfAborted();
    if(active)setState({binding,result:{kind:"ready",value}});
   }catch{if(active&&!controller.signal.aborted)setState({binding,result:{kind:"error"}});}
  };
  void run();return()=>{active=false;controller.abort();};
 },[binding]);
 return currentChecklistLoad(binding,state);
}
