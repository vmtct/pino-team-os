/** PAP-1568: actor-pinned browser port. Only the server may admit the actual feature. */
import {createGuestHouseApi} from "./reception-guest-house-api";
import {indexedGuestHouseJournal,type GuestHouseJournal} from "./reception-guest-journal";
import {validGuestActor,type GuestHouseRuntimePort} from "./reception-guest-intent";
const root="/api/tos-learning/pinoria/house/guests";
export async function readReceptionGuestActor(signal:AbortSignal,request:typeof fetch=fetch):Promise<string>{
 const r=await request(root+"/session",{signal,credentials:"same-origin",cache:"no-store"});
 if(!r.ok)throw Error("GUEST_SESSION_UNAVAILABLE");
 const raw:unknown=await r.json();
 signal.throwIfAborted();
 if(!raw||typeof raw!=="object"||Object.keys(raw).length!==1||!("data" in raw)||!raw.data||typeof raw.data!=="object"||Object.keys(raw.data).length!==1||!("actorId" in raw.data)||typeof raw.data.actorId!=="string"||!validGuestActor(raw.data.actorId))throw Error("GUEST_SESSION_UNVERIFIED");
 return raw.data.actorId;
}
export function createActorPinnedGuestRuntime(actorId:string,journal:GuestHouseJournal,request:typeof fetch=fetch):GuestHouseRuntimePort{
 if(!validGuestActor(actorId))throw Error("GUEST_SESSION_UNVERIFIED");
 const verifyActor=async()=>await readReceptionGuestActor(AbortSignal.timeout(15000),request)===actorId;
 const pinned:typeof fetch=async(url,options)=>{
  if(typeof url!=="string"||!url.startsWith(root+"/")||url===root+"/session")throw Error("GUEST_ROUTE_UNVERIFIED");
  const headers=new Headers(options?.headers);headers.set("x-pino-expected-actor",actorId);
  const signal=AbortSignal.any([AbortSignal.timeout(15000),...(options?.signal?[options.signal]:[])]);
  if(!await verifyActor())throw Error("GUEST_ACTOR_CHANGED");
  signal.throwIfAborted();
  const result=await request(url,{...options,headers,signal,credentials:"same-origin",cache:"no-store"});
  if(!await verifyActor())throw Error("GUEST_ACTOR_CHANGED");
  signal.throwIfAborted();
  return result;
 };
 return Object.freeze({actorId,journal,verifyActor,api:createGuestHouseApi(pinned)});
}
export function browserGuestHouseRuntime(actorId:string){return createActorPinnedGuestRuntime(actorId,indexedGuestHouseJournal(actorId));}

/** The existing Reception host supplies its independently authenticated actor and Center.
 * Never mount a Guest feature merely because a browser claims a staging hostname.
 */
export async function admitGuestHouseRuntime(
 hostname:string,expectedActor:string,centerId:string,signal:AbortSignal,
 request:typeof fetch=fetch,create:(actor:string)=>GuestHouseRuntimePort=browserGuestHouseRuntime,
):Promise<GuestHouseRuntimePort|null>{
 if(hostname!=="tos.staging.pinohouse.art"||!validGuestActor(expectedActor)||!validGuestActor(centerId))return null;
 try{
  const actor=await readReceptionGuestActor(signal,request);
  if(actor!==expectedActor)return null;
  const port=create(actor);
  if(port.actorId!==actor)return null;
  await port.api.recent(centerId,signal); // Actual Core Center-scoped read authorization.
  if(!await port.verifyActor())return null;
  signal.throwIfAborted();
  return port;
 }catch{return null;}
}
