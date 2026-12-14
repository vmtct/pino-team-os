/** PAP-2768: in-memory native M1B Station controller.
 * The admitted host supplies fresh authorized read + verified QA seed, and a
 * simulation-only admission port. No network writer, storage or transport.
 * Worker settlement is an external review-harness operation, not a UI action.
 */
import {createNativeAsyncGiftState,observeNativeAsyncGiftRead,advanceNativeAsyncGiftScene,beginNativeAsyncGift,settleNativeAsyncGiftAdmission,settleNativeAsyncGiftWorker,nativeAsyncGiftStationTurn,type NativeAsyncGiftState} from "./pap2768-student-house-native-async-session";
import type {GiftRuntimeReviewAdmission} from "./pap2768-student-house-runtime-review";
import type {RuntimeGiftRead} from "./pap2768-student-house-runtime-read";
import type {RuntimeAsyncGiftSeed} from "./pap2768-student-house-runtime-async";
import type {GiftIntent} from "./pap2768-student-house-gift";

export type NativeAsyncReadSnapshot=Readonly<{
 admission:GiftRuntimeReviewAdmission;read:RuntimeGiftRead|null;seed:RuntimeAsyncGiftSeed|null;
}>;
export type NativeAsyncReviewPort=Readonly<{
 kind:"STAGING_SIMULATED_REVIEW";
 read:(signal:AbortSignal)=>Promise<NativeAsyncReadSnapshot|null>;
 simulateAdmission:(request:Readonly<{sequence:number;intent:GiftIntent}>,signal:AbortSignal)=>Promise<boolean>;
}>;
export function createNativeAsyncGiftController(scope:GiftRuntimeReviewAdmission,port:NativeAsyncReviewPort){
 if(scope.environment!=="staging"||port.kind!=="STAGING_SIMULATED_REVIEW"||scope.canChoose!==true||!scope.authorizedCenterIds.includes(scope.centerId))throw Error("Gift review unavailable");
 const lifetime=new AbortController();
 const listeners=new Set<()=>void>();
 let state=createNativeAsyncGiftState(scope),disposed=false,command=false;
 let active:Promise<NativeAsyncReadSnapshot|null>|null=null;
 const publish=(next:NativeAsyncGiftState)=>{if(!disposed&&next!==state){state=next;listeners.forEach(notify=>notify());}};
 const unavailable=()=>publish(observeNativeAsyncGiftRead(state,scope,null,null));
 const refreshRead=():Promise<NativeAsyncReadSnapshot|null>=>{
  if(disposed)return Promise.resolve(null);
  if(active)return active;
  const task=Promise.resolve().then(()=>{lifetime.signal.throwIfAborted();return port.read(lifetime.signal);}).then(snapshot=>{
   if(disposed)return null;
   if(!snapshot){unavailable();return null;}
   publish(observeNativeAsyncGiftRead(state,snapshot.admission,snapshot.read,snapshot.seed));
   return snapshot;
  }).catch(()=>{if(!disposed)unavailable();return null;});
  active=task;
  void task.then(()=>{if(active===task)active=null;});
  return task;
 };
 const refresh=async()=>{await refreshRead();};
 const submit=async(intent:GiftIntent):Promise<void>=>{
  if(disposed||command||state.closed||!nativeAsyncGiftStationTurn(state))throw Error("Gift review unavailable");
  command=true;
  let sequence:number|null=null;
  try{
   // A fresh native read, never an in-memory turn alone, admits a request.
   if(active)await active;
   const fresh=await refreshRead();
   if(disposed||!fresh?.seed||!fresh.read||!state.readable||state.closed)throw Error("Visit review unavailable");
   const next=beginNativeAsyncGift(state,fresh.admission,fresh.read,fresh.seed,intent);
   if(!next.binding?.review.pending||next.binding.review.pending.sequence===state.binding?.review.pending?.sequence){publish(next);throw Error("Stale Gift review intent");}
   sequence=next.binding.review.pending.sequence;
   const exact=next.binding.review.pending.intent;
   publish(next);
   const accepted=await port.simulateAdmission({sequence,intent:exact},lifetime.signal);
   if(disposed)throw Error("Gift review unavailable");
   // A checkout, denied read or superseded pending command wins over a late
   // simulation reply. Recheck current native authorization before admission.
   if(active)await active;
   await refreshRead();
   if(disposed||!state.readable||state.closed||state.binding?.review.pending?.sequence!==sequence)throw Error("Gift review no longer current");
   publish(settleNativeAsyncGiftAdmission(state,sequence,accepted===true));
   const review=state.binding?.review;
   if(accepted!==true||!review||review.pending||review.phase!=="AMBIENT"||(exact.action==="SELECT"?review.job?.sequence!==sequence||review.job.status!=="ACCEPTED":!review.skipped))throw Error("Gift review request rejected");
  }catch(e){
   if(!disposed&&sequence!==null&&state.binding?.review.pending?.sequence===sequence)publish(settleNativeAsyncGiftAdmission(state,sequence,false));
   throw e;
  }finally{command=false;}
 };
 return {
  getSnapshot:()=>state,
  subscribe:(notify:()=>void)=>{if(disposed)return ()=>{};listeners.add(notify);return ()=>{listeners.delete(notify);};},
  getTurn:()=>disposed?null:nativeAsyncGiftStationTurn(state),
  refresh,submit,
  advanceScene:()=>{if(!disposed)publish(advanceNativeAsyncGiftScene(state));},
  settleReviewWorker:(sequence:number,committed:boolean)=>{if(!disposed)publish(settleNativeAsyncGiftWorker(state,sequence,committed));},
  dispose:()=>{if(disposed)return;disposed=true;lifetime.abort();state=createNativeAsyncGiftState(scope);listeners.clear();}
 };
}
export type NativeAsyncGiftController=ReturnType<typeof createNativeAsyncGiftController>;
