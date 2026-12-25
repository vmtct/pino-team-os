"use client";
import {useEffect,useRef} from "react";

// Only the top mounted view consumes Back. Keep Next's existing history data.
export function useClassroomBack(active:boolean,close:()=>void){
 const latest=useRef(close);
 useEffect(()=>{latest.current=close});
 const previous=useRef<string|undefined>(undefined);
 const entry=useRef("");
 useEffect(()=>{
  if(!active)return;
  const parent=history.state?.classroomEntry;
  if(!entry.current||entry.current!==parent){
   previous.current=parent;
   entry.current=crypto.randomUUID();
   history.pushState({...history.state,classroomEntry:entry.current},"");
  }
  function back(event:PopStateEvent){
   if(event.state?.classroomEntry!==previous.current)return;
   entry.current="";
   latest.current();
  }
  window.addEventListener("popstate",back);
  return ()=>window.removeEventListener("popstate",back);
 },[active]);
}
