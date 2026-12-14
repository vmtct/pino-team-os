/** PAP-2768: in-memory native Station controller. No writer, storage, or event bus.
 * Host supplies a freshly authorized read port for one exact QA Visit. */
import {createRuntimeGiftSession,observeRuntimeGiftVisit,unavailableRuntimeGiftRead,beginRuntimeGiftCommand,completeRuntimeGiftCommand,stationRuntimeGiftTurn,type RuntimeGiftSession} from "./pap2768-student-house-runtime-session";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {RuntimeGiftRead} from "./pap2768-student-house-runtime-read";
import type {GiftIntent} from "./pap2768-student-house-gift";

export type RuntimeGiftReader=(signal:AbortSignal)=>Promise<RuntimeGiftRead|null>;
export function createRuntimeGiftController(admission:GiftRuntimeReviewAdmission,read:RuntimeGiftReader){
 let state=createRuntimeGiftSession(admission),disposed=false,command=false;
 let active:Promise<void>|null=null;
 const lifetime=new AbortController();
 const listeners=new Set<()=>void>();
 const publish=(next:RuntimeGiftSession)=>{
  if(disposed||state===next)return;
  state=next;listeners.forEach(notify=>notify());
 };
 const observe=(result:RuntimeGiftRead|null)=>publish(result?observeRuntimeGiftVisit(state,result.visit,result.projection):unavailableRuntimeGiftRead(state));
 const refresh=():Promise<void>=>{
  if(disposed||state.closed||command)return Promise.resolve();
  if(active)return active;
  const task=Promise.resolve().then(()=>read(lifetime.signal)).then(observe).catch(()=>publish(unavailableRuntimeGiftRead(state)));
  active=task;
  void task.then(()=>{if(active===task)active=null;});
  return task;
 };
 const submit=async(intent:GiftIntent):Promise<void>=>{
  if(disposed||command||state.closed)throw Error("Gift review unavailable");
  command=true;
  try{
   if(active)await active;
   if(disposed)throw Error("Gift review unavailable");
   const pending=beginRuntimeGiftCommand(state,intent);
   if(pending===state||!pending.pending)throw Error("Stale Gift review intent");
   publish(pending);
   let fresh:RuntimeGiftRead|null;
   try{fresh=await read(lifetime.signal);}catch{publish(unavailableRuntimeGiftRead(state));throw Error("Gift review read unavailable");}
   if(disposed)throw Error("Gift review unavailable");
   if(!fresh){publish(unavailableRuntimeGiftRead(state));throw Error("Visit review unavailable");}
   const next=completeRuntimeGiftCommand(state,pending.pending.sequence,fresh.visit,fresh.projection,"CONFIRM");
   publish(next);
   if(next.closed||!next.readable||!next.turn||next.turn.status!==(intent.action==="SELECT"?"GRANTED":"SKIPPED"))throw Error("Gift review not resolved");
  }finally{command=false;}
 };
 return {
  getSnapshot:()=>state,
  subscribe:(notify:()=>void)=>{listeners.add(notify);return ()=>{listeners.delete(notify);};},
  refresh,submit,
  getTurn:()=>disposed?null:stationRuntimeGiftTurn(state),
  dispose:()=>{disposed=true;lifetime.abort();state=unavailableRuntimeGiftRead(state);listeners.clear();}
 };
}
export type RuntimeGiftController=ReturnType<typeof createRuntimeGiftController>;
