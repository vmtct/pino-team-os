// PAP-2032: consume authoritative Core mode metadata; no transport or authorization implementation.
import {planPersonWishRead,decodePersonWishRead,type PersonWishReadPlan} from "./person-pls-wish-bo-read-contract";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fail=():never=>{throw Error("WISH_ECONOMY_READ_UNAVAILABLE");};
type Result={status:number;body:unknown};
export type WishEconomyMode=Readonly<{centerId:string;mode:"ABSENT";epoch:0}|{centerId:string;mode:"LEGACY";epoch:1}|{centerId:string;mode:"DRAIN";epoch:2}|{centerId:string;mode:"PERSON";epoch:3}>;
export function parseWishEconomyMode(result:Result,centerId:string):WishEconomyMode{
 if(!uuid.test(centerId)||result.status!==200||!result.body||typeof result.body!=="object"||!("data" in result.body))return fail();
 const d=result.body.data;
 if(!d||typeof d!=="object"||Array.isArray(d))return fail();
 const x=d as Record<string,unknown>;
 if(Object.keys(x).length!==3||x.centerId!==centerId)return fail();
 if(x.mode==="ABSENT"&&x.epoch===0)return Object.freeze({centerId,mode:"ABSENT",epoch:0});
 if(x.mode==="LEGACY"&&x.epoch===1)return Object.freeze({centerId,mode:"LEGACY",epoch:1});
 if(x.mode==="DRAIN"&&x.epoch===2)return Object.freeze({centerId,mode:"DRAIN",epoch:2});
 if(x.mode==="PERSON"&&x.epoch===3)return Object.freeze({centerId,mode:"PERSON",epoch:3});
 return fail();
}
export type ModeReader=(scope:{centerId:string},signal:AbortSignal)=>Promise<Result>;
export type NativeRead=(request:PersonWishReadPlan["request"],signal:AbortSignal)=>Promise<Result>;
export function nativeCatalogReader(expected:WishEconomyMode,readMode:ModeReader,read:NativeRead){
 const centerId=expected.centerId,epoch=expected.epoch;
 if(expected.mode!=="PERSON"||epoch!==3||!uuid.test(centerId))return fail();
 const url="https://bo.staging.pinohouse.art/api/bo/pinoria/person-pls-wish/events";
 async function verify(signal:AbortSignal){
  signal.throwIfAborted();
  const state=parseWishEconomyMode(await readMode({centerId},signal),centerId);
  signal.throwIfAborted();
  if(state.mode!=="PERSON"||state.epoch!==epoch)return fail();
 }
 async function get(scope:{centerId:string},path:string,query:URLSearchParams,signal:AbortSignal){
  if(scope.centerId!==centerId)return fail();
  const plan=planPersonWishRead({url:url+path+"?"+query,environment:"staging",mode:"PERSON",method:"GET"});
  await verify(signal);
  const result=await read(plan.request,signal);
  signal.throwIfAborted();
  // Validate the wire readback, but retain its original wire shape for the existing catalog.
  decodePersonWishRead(plan,result);
  await verify(signal);
  if(!result.body||typeof result.body!=="object"||!("data" in result.body))return fail();
  return result.body.data;
 }
 return Object.freeze({
  load:(s:{centerId:string;limit:number;before?:{createdAt:string;eventId:string}},signal:AbortSignal)=>get(s,"",new URLSearchParams({centerId:s.centerId,limit:String(s.limit),...(s.before?{beforeCreatedAt:s.before.createdAt,beforeEventId:s.before.eventId}:{})}),signal),
  loadDetail:(s:{centerId:string;eventId:string},signal:AbortSignal)=>get(s,"/"+s.eventId,new URLSearchParams({centerId:s.centerId}),signal)
 });
}
