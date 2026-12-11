"use client";
import {useCallback,useEffect,useState} from "react";
import {readTosM11CanonicalTab,nextTosM11CanonicalTabHref,type TosM11TabbedApp,type TosM11Tab} from "@/lib/tos-m11-canonical-tabs";
/** Same-app navigation retains existing readiness, pending form and receipt state.
 * Direct reload still independently goes through server/Core admission. */
export function useTosCanonicalTab<A extends TosM11TabbedApp>(app:A,initialTab:TosM11Tab<A>,canonicalCenterId?:string):[TosM11Tab<A>,(next:TosM11Tab<A>)=>void]{
 const [tab,setTab]=useState<TosM11Tab<A>>(initialTab);
 useEffect(()=>{
  if(!canonicalCenterId)return;
  const sync=()=>{const next=readTosM11CanonicalTab(new URL(window.location.href),app,canonicalCenterId);if(next!==null)setTab(next);};
  sync();window.addEventListener("popstate",sync);
  return()=>window.removeEventListener("popstate",sync);
 },[app,canonicalCenterId,initialTab]);
 const select=useCallback((next:TosM11Tab<A>)=>{
  if(!canonicalCenterId){setTab(next);return;}
  const url=new URL(window.location.href);
  const href=nextTosM11CanonicalTabHref(url,app,canonicalCenterId,next);
  if(!href)return;
  // Keep current app and exact Center; no cross-app or query-sourced action.
  if(url.pathname+url.search!==href){try{window.history.pushState(null,"",href);}catch{return;}}
  setTab(next);
 },[app,canonicalCenterId]);
 return [tab,select];
}
