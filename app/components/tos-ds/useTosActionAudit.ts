"use client";
import {useCallback,useEffect,useRef} from "react";
import {TosAuditQueue,type TosAuditScope} from "@/lib/tos-action-audit-queue";
import type {TosActionIntent} from "@/lib/tos-action-intent";

async function send(scope:TosAuditScope,events:readonly TosActionIntent[]):Promise<string[]> {
 const controller=new AbortController();
 const timer=setTimeout(()=>controller.abort(),8000);
 try{
  const response=await fetch("/api/workforce/action-intents",{method:"POST",credentials:"same-origin",cache:"no-store",keepalive:true,signal:controller.signal,headers:{"content-type":"application/json"},body:JSON.stringify({centerId:scope.centerId,expectedActorId:scope.actorId,events})});
  if(!response.ok)throw Error("AUDIT_DELIVERY_UNAVAILABLE");
  const body=await response.json() as {data?:{acceptedIds?:unknown}};
  const ids=body.data?.acceptedIds;
  if(!Array.isArray(ids)||!ids.every(id=>typeof id==="string"))throw Error("AUDIT_RECEIPT_INVALID");
  return ids;
 }finally{clearTimeout(timer)}
}
/** Only authenticated canonical Staff on the exact Staging host. Never run in review or Founder mode. */
export function useTosActionAudit(actorId:string|undefined,centerId:string|undefined,enabled:boolean){
 const queueRef=useRef<{queue:TosAuditQueue;actorId:string;centerId:string}|null>(null);
 useEffect(()=>{
  if(!enabled||!actorId||!centerId||window.location.origin!=="https://tos.staging.pinohouse.art")return;
  let storage:Storage|null=null;
  try{storage=window.localStorage}catch{/* Memory fallback. */}
  const queue=new TosAuditQueue({actorId,centerId},storage,send);
  queueRef.current={queue,actorId,centerId};
  const flush=()=>{void queue.flush()};
  const tick=window.setInterval(flush,3000);
  window.addEventListener("online",flush);
  const changed=(event:StorageEvent)=>{if(event.storageArea===storage&&event.key?.startsWith(queue.key))flush()};
  window.addEventListener("storage",changed);
  flush();
  return()=>{queue.stop();queueRef.current=null;window.clearInterval(tick);window.removeEventListener("online",flush);window.removeEventListener("storage",changed)}
 },[actorId,centerId,enabled]);
 return useCallback((event:TosActionIntent)=>{
  if(!enabled||!actorId||!centerId||window.location.origin!=="https://tos.staging.pinohouse.art")return;
  const active=queueRef.current;
  if(!active||active.actorId!==actorId||active.centerId!==centerId)return false;
  return active.queue.record(event);
 },[actorId,centerId,enabled]);
}
