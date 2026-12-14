/** PAP-2768: display-only M1B event contract. This is NOT an ownership receipt,
 * permission, transport, or an authoritative business event. The native TV host
 * must first authorize the current published policy and verify its own Visit/read. */
import {stationRuntimeGiftTurn,type RuntimeGiftSession} from "./pap2768-student-house-runtime-session";
import {parseDressingProjection,type DressingItem} from "./pinoria-tv-dressing-read";

export type RuntimeGiftReviewEvent=Readonly<{
 kind:"SIMULATED_REVIEW"; centerId:string; visitId:string; visitVersion:number;
 offerDigest:string; status:"GRANTED"|"SKIPPED"; itemId:string|null;
}>;
export type RuntimeGiftViewerScope=Readonly<{
 canView:boolean; centerId:string; policyRef:string; visitId:string; visitVersion:number;
}>;
export type RuntimeGiftTvOutcome=Readonly<{status:"GRANTED"|"SKIPPED";receipt:DressingItem|null}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const validVersion=(x:unknown):x is number=>typeof x==="number"&&Number.isSafeInteger(x)&&x>0;
const digest=async(items:readonly DressingItem[])=>{
 const raw=JSON.stringify(items.map(i=>[i.itemId,i.displayName,i.image.mimeType,i.image.bytesBase64]));
 const bytes=await crypto.subtle.digest("SHA-256",new TextEncoder().encode(raw));
 return Array.from(new Uint8Array(bytes),b=>b.toString(16).padStart(2,"0")).join("");
};
/** Event deliberately contains no name, image, credential, actor permission or Avatar id. */
export async function makeRuntimeGiftReviewEvent(session:RuntimeGiftSession):Promise<RuntimeGiftReviewEvent|null>{
 const turn=stationRuntimeGiftTurn(session);
 if(!turn||(turn.status!=="GRANTED"&&turn.status!=="SKIPPED")||!validVersion(session.visitVersion))return null;
 return {kind:"SIMULATED_REVIEW",centerId:turn.centerId,visitId:turn.visitId,visitVersion:session.visitVersion,
  offerDigest:await digest(turn.items),status:turn.status,itemId:turn.awardedItemId};
}
/** TV must consume its OWN fresh scoped projection. Never use Station-supplied media
 * or accept an event as authorization. A stale, denied or changed Visit fails closed. */
export async function projectRuntimeGiftTvOutcome(
 value:unknown,scope:RuntimeGiftViewerScope,projection:unknown,
):Promise<RuntimeGiftTvOutcome|null>{
 if(!scope.canView||!uuid.test(scope.centerId)||!uuid.test(scope.visitId)||!validVersion(scope.visitVersion)||
  scope.policyRef!=="tvp2-house-ambient-"+scope.centerId||!value||typeof value!=="object"||Array.isArray(value))return null;
 const x=value as Record<string,unknown>;
 const keys=["kind","centerId","visitId","visitVersion","offerDigest","status","itemId"];
 if(Object.keys(x).length!==keys.length||!keys.every(k=>Object.hasOwn(x,k))||
  x.kind!=="SIMULATED_REVIEW"||x.centerId!==scope.centerId||x.visitId!==scope.visitId||x.visitVersion!==scope.visitVersion||
  typeof x.offerDigest!=="string"||!/^[a-f0-9]{64}$/.test(x.offerDigest)||
  (x.status!=="GRANTED"&&x.status!=="SKIPPED"))return null;
 const items=parseDressingProjection(projection,scope);
 if(items===null||await digest(items)!==x.offerDigest)return null;
 if(x.status==="SKIPPED")return x.itemId===null?{status:"SKIPPED",receipt:null}:null;
 const receipt=items.find(i=>i.itemId===x.itemId);
 return receipt?{status:"GRANTED",receipt}:null;
}
