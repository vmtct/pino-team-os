"use client";
import {createContext,useContext,useEffect,useLayoutEffect,useRef,useState,type ButtonHTMLAttributes,type ReactNode} from "react";
import {planTosAction,type TosActionGate,type TosActionIntent} from "@/lib/tos-action-intent";

type IntentSink=(action:string,gate?:TosActionGate)=>void;
const ActionFeedbackContext=createContext<IntentSink|null>(null);
/** Native feedback plus optional authenticated audit sink; domain commands remain independent. */
export function TosActionFeedbackProvider({children,onIntent,toastClassName,idleClassName}:{children:ReactNode;onIntent?:(intent:TosActionIntent)=>boolean|void;toastClassName?:string;idleClassName?:string}){
 const [notice,setNotice]=useState<{id:string;message:string}|null>(null);
 const journal=useRef<TosActionIntent[]>([]);
 const sinkRef=useRef(onIntent);useLayoutEffect(()=>{sinkRef.current=onIntent},[onIntent]);
 const sink=useRef<IntentSink>((action,gate)=>{
  const id=crypto.randomUUID();
  const intent=planTosAction(action,gate,id,new Date().toISOString());
  journal.current.push(intent);if(journal.current.length>100)journal.current.shift();
  let queued=true;try{queued=sinkRef.current?.(intent)!==false}catch{queued=false}
  if(gate||!queued)setNotice({id,message:[gate?.message,!queued?"Chưa ghi nhận được audit thao tác này. Hãy báo quản lý nếu lặp lại.":undefined].filter(Boolean).join(" ")});
 });
 useEffect(()=>{if(!notice)return;const timer=setTimeout(()=>setNotice(null),6500);return()=>clearTimeout(timer)},[notice]);
 return <ActionFeedbackContext.Provider value={sink.current}>{children}<div role="status" aria-live="polite" aria-atomic="true" className={notice?toastClassName:idleClassName} data-tos-action-feedback>{notice?.message}</div></ActionFeedbackContext.Provider>;
}
export function TosIntentButton({actionCode,gate,children,onClick,type="button",disabled, ...props}:Omit<ButtonHTMLAttributes<HTMLButtonElement>,"aria-disabled">&{actionCode:string;gate?:TosActionGate}){
 const sink=useContext(ActionFeedbackContext);
 const [fallback,setFallback]=useState("");
 useEffect(()=>{if(!fallback)return;const timer=setTimeout(()=>setFallback(""),6500);return()=>clearTimeout(timer)},[fallback]);
 const blocked=gate??(disabled?{code:"ACTION_UNAVAILABLE",message:"Thao tác chưa khả dụng. Vui lòng kiểm tra điều kiện hoặc thử lại."}:undefined);
 return <><button {...props} type={type} aria-disabled={blocked?true:undefined} data-tos-action={actionCode} onClick={event=>{
  if(blocked){event.preventDefault();event.stopPropagation();if(sink)sink(actionCode,blocked);else setFallback(blocked.message);return;}
  sink?.(actionCode);onClick?.(event);
 }}>{children}</button>{fallback&&<div role="status" aria-live="polite">{fallback}</div>}</>;
}
