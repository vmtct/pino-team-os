/** PAP-2768: bind the already-authorized native TV to the isolated review
 * projection. No Station event, simulated command receipt, or review flag
 * grants viewer authority. Native presence and cursor remain authoritative.
 */
import type {NativeAsyncTvScope,NativeAsyncTvView,NativeAsyncTvSeed,NativeAsyncTvRead} from "./pap2768-student-house-native-async-tv";
import type {NativeAsyncTvReadAdmission,NativeAsyncTvReadPort} from "./pap2768-student-house-native-async-tv-read";
import type {PresenceActor} from "@/app/pinoria-tv/presence-contract";
export type NativeAsyncTvMount=Readonly<{
 admission:NativeAsyncTvReadAdmission;
 port:NativeAsyncTvReadPort;
 // Host provides this simulation-only port after its own server admission.
 readReview:(signal:AbortSignal)=>Promise<Readonly<{seed:NativeAsyncTvSeed;read:NativeAsyncTvRead}>|null>;
}>;
/** Real M3 reader, admitted by the same native host. No review seed or mock. */
export type NativeLiveGiftTvMount=Readonly<{admission:NativeAsyncTvReadAdmission;readLive:(signal:AbortSignal,minimumCursor:number)=>Promise<NativeAsyncTvView|null>}>;
export type GiftTvMount=NativeAsyncTvMount|NativeLiveGiftTvMount;
export type NativeTvSceneScope=Readonly<{kind:"arrival"|"departure";pinoriaSelfId:string;sourceType:string;sourceId:string}>;
export function isPinnedGiftScene(scope:NativeAsyncTvScope,scene:NativeTvSceneScope|null):boolean{
 return !!scene&&scene.pinoriaSelfId===scope.selfId&&scene.sourceType===(scope.sourceType??"STUDENT_VISIT")&&scene.sourceId===scope.visitId;
}
export function nativeGiftMountScope(scope:NativeAsyncTvScope,centerId:string,policyRef:string|undefined):boolean{
 return scope.environment==="staging"&&scope.canView===true&&scope.isolatedReview===true&&centerId===scope.centerId&&policyRef===scope.policyRef&&policyRef==="tvp2-house-ambient-"+centerId;
}
/** Require the actual ReceptionTv actor/source as well as the independent
 * read projection. Departure, denial and a newer native cursor fence it. */
export function selectNativeGiftTvView(scope:NativeAsyncTvScope,view:NativeAsyncTvView|null,host:Readonly<{
 centerId:string;policyRef?:string;connected:boolean;cursor:number;inside:readonly PresenceActor[];scene:NativeTvSceneScope|null;
}>):NativeAsyncTvView|null{
 if(!nativeGiftMountScope(scope,host.centerId,host.policyRef)||!host.connected||!view||
 view.centerId!==scope.centerId||view.visitId!==scope.visitId||view.selfId!==scope.selfId||
 !Number.isSafeInteger(host.cursor)||view.cursor<host.cursor||
 (host.scene?.kind==="departure"&&isPinnedGiftScene(scope,host.scene)))return null;
 const actors=host.inside.filter(a=>a.sources.some(s=>s.sourceType===(scope.sourceType??"STUDENT_VISIT")&&s.sourceId===scope.visitId));
 if(actors.length!==1||actors[0].pinoriaSelfId!==scope.selfId||actors[0].actorType!==(scope.sourceType==="TIMEKEEPING_SESSION"?"STAFF":"LEARNER")||
  (scope.sourceType!=="TIMEKEEPING_SESSION"&&actors[0].experience&&actors[0].experience.studentProfileId!==scope.studentProfileId))return null;
 return view;
}
