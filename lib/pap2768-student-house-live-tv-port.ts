/** PAP-2768/PAP-650: read-only live TV port for the independently admitted
 * native QA scope. No Station command, synthetic seed, or request receipt.
 * Use actual Presence, published policy, Dressing and canonical Wearing.
 */
import {createAvatarReaderV2Port,readGiftFaceBlink,type GiftFaceBlinkCache} from "./pap2936-avatar-frame-v2";
import {readNativeAsyncTvSnapshot,type NativeAsyncTvReadAdmission} from "./pap2768-student-house-native-async-tv-read";
import type {NativeAsyncTvView} from "./pap2768-student-house-native-async-tv";
import {createGiftCoreClient,discoverGiftWearing,type GiftLiveWearing,type GiftTvDiscoveryScope} from "./pap2768-student-house-core-client";
import {projectLiveGiftWearing,type WearingMedia} from "./pap2768-student-house-wearing-projection";
import {displayNameForSharedTv,eligibleTvEvent} from "./pinoria-tv-policy-runtime";
import type {NativeGiftStageProof} from "./pap2768-student-house-native-stage";
import {STUDENT_HOUSE_STAGE_HOST} from "./pap2768-student-house-stage-contract";

type Port=Readonly<{origin:string;verifyViewer:(signal:AbortSignal)=>Promise<Omit<NativeGiftStageProof,"studentProfileId">&{studentProfileId:string|null}>;fetch:typeof fetch}>;
type Scene=Readonly<{kind:"arrival"|"departure";pinoriaSelfId:string;sourceType:string;sourceId:string;phase:string}>;
const deny=():never=>{throw Error("Canonical Gift TV unavailable");};
const equal=(a:unknown,b:unknown)=>JSON.stringify(a)===JSON.stringify(b);
type CacheEntry=Readonly<{key:string;media:WearingMedia}>;
const layerKey=(l:GiftLiveWearing["layers"][number])=>JSON.stringify(l);
/** Hello is owned by the actual native scene, not the Gift backend. An
 * accepted command (AMBIENT) wins over any pending arrival performance. */
export function liveGiftTvScene(view:NativeAsyncTvView|null,scene:Scene|null):NativeAsyncTvView|null{
 if(!view)return null;
 const same=!!scene&&scene.pinoriaSelfId===view.selfId&&(scene.sourceType==="STUDENT_VISIT"||scene.sourceType==="TIMEKEEPING_SESSION")&&scene.sourceId===view.visitId;
 if(same&&scene.kind==="departure")return null;
 if(same&&scene.kind==="arrival"&&scene.phase==="performance"&&view.phase!=="AMBIENT")return {...view,phase:"HELLO",offers:[]};
 if(view.phase==="HELLO")return {...view,phase:"AMBIENT",offers:[]};
 return view;
}
export function createLiveGiftTvPort(a:NativeAsyncTvReadAdmission,port:Port,clock:()=>Date=()=>new Date()){
 const scope:GiftTvDiscoveryScope={centerId:a.centerId,visitId:a.visitId,selfId:a.selfId,policyRef:a.policyRef};
 if(a.environment!=="staging"||!a.canView||!a.isolatedReview||port.origin!=="https://"+STUDENT_HOUSE_STAGE_HOST||
 a.policyRef!=="tvp2-house-ambient-"+a.centerId)return deny();
 const verify=async(signal:AbortSignal)=>{
  signal.throwIfAborted();const p=await port.verifyViewer(signal);signal.throwIfAborted();
  if(p.surface!=="TV"||p.actorId!==a.actorId||p.staffMemberId!==a.staffMemberId||p.centerId!==a.centerId||p.selfId!==a.selfId||p.studentProfileId!==a.studentProfileId)return deny();
  return p;
 };
 const nativePort={...port,verifyViewer:verify};
 const discoveryPort={fetch:port.fetch,verify:async(signal:AbortSignal)=>{await verify(signal);return scope;}};
 let blink:GiftFaceBlinkCache|undefined;
 let cache=new Map<string,CacheEntry>(),last:GiftLiveWearing|null=null,cursor=0,present=false,retired=false,running=false;
 const read=async(signal:AbortSignal,minimumCursor=0):Promise<NativeAsyncTvView|null>=>{
  if(retired||running)return null;
  running=true;
  try{
   // First and final Presence snapshots use the actual published Viewer read,
   // not ArrivalDesk or guessed revision. Physical departure wins.
   const first=await readNativeAsyncTvSnapshot(a,nativePort,signal,Math.max(cursor,minimumCursor),false);
   cursor=first.cursor;
   if(!first.present){if(present)retired=true;cache.clear();return null;}
   present=true;
   const projection=await discoverGiftWearing(scope,discoveryPort,signal,last);
   const client=createGiftCoreClient(projection.scope,{fetch:port.fetch,verify:async s=>{await verify(s);return projection.scope;}});
   const next=new Map<string,CacheEntry>();
   // At most two private media requests in flight. Only validated bytes with
   // the same immutable item revision/digest/calibration can be reused.
   for(let i=0;i<projection.layers.length;i+=2){
    await Promise.all(projection.layers.slice(i,i+2).map(async layer=>{
     const key=layerKey(layer),stored=cache.get(layer.itemId);
     const media=stored?.key===key?stored.media:await client.media(projection,layer,signal);
     next.set(layer.itemId,{key,media});
    }));
   }
   const face=next.get(projection.wearing.slots.FACE??"")?.media;
   const paired=face?.slot==="FACE"?await readGiftFaceBlink({
    centerId:a.centerId,policyRef:a.policyRef,selfId:a.selfId,sourceId:a.visitId,...(a.sourceType==="TIMEKEEPING_SESSION"?{actorType:"STAFF" as const,sourceType:"TIMEKEEPING_SESSION" as const}:{actorType:"LEARNER" as const,sourceType:"STUDENT_VISIT" as const})
   },{src:"data:"+face.image.mimeType+";base64,"+face.image.bytesBase64,
    positionX:face.positionX,positionY:face.positionY,scale:face.scale,rotationDegrees:face.rotationDegrees
   },signal,createAvatarReaderV2Port(port.fetch),blink):null;
   const final=await readNativeAsyncTvSnapshot(a,nativePort,signal,cursor,projection.phase==="UNRESOLVED");
   cursor=final.cursor;
   if(!final.present){retired=true;cache.clear();return null;}
   const firstActor=first.presence.data.actors[0],actor=final.presence.data.actors[0];
   const opened=(v:typeof actor)=>v.sources.find(s=>s.sourceType===(a.sourceType??"STUDENT_VISIT")&&s.sourceId===a.visitId)?.openedAt;
   if(!opened(actor)||opened(firstActor)!==opened(actor)||!equal(first.published,final.published))return deny();
   const current=await discoverGiftWearing(scope,discoveryPort,signal,projection);
   // A simultaneous settlement, version change or lost authority must be
   // observed on the next complete cycle, never partial-equip this frame.
   if(!equal(current,projection))return null;
   await verify(signal);
   const baseLayers=projectLiveGiftWearing(current.wearing,[...next.values()].map(v=>v.media));
   if(!baseLayers)return deny();
   blink=paired??undefined;
   const layers=baseLayers.map(layer=>layer.slot==="FACE"&&paired?.closeEyeSrc&&layer.src===paired.defaultFace.src
    ?{...layer,closeEyeSrc:paired.closeEyeSrc}:layer);
   const policy=final.published.data.configuration;
   const unresolved=current.phase==="UNRESOLVED"&&eligibleTvEvent(policy,"ARRIVAL",opened(actor)!,clock());
   const offered=unresolved?final.dressing?.data.items??[]:[];
   const view:NativeAsyncTvView={centerId:a.centerId,visitId:a.visitId,selfId:a.selfId,cursor,phase:offered.length?"CHOICE":unresolved?"HELLO":"AMBIENT",
    wearing:current.wearing,name:displayNameForSharedTv(policy,actor.displayName),offers:offered,layers};
   cache=next;last=current;
   return view;
  }catch(e){cache.clear();throw e;}finally{running=false;}
 };
 return {read};
}
