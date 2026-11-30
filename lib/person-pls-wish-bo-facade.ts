// PAP-2032: native read-only facade, existing BO provider remains authoritative.
import type {BoAccessRequest,BoAccessResponse} from "./bo-core";
import {planPersonWishRead,decodePersonWishRead,type PersonWishReadPlan} from "./person-pls-wish-bo-read-contract";
import {parseWishEconomyMode} from "./person-pls-wish-bo-economy-consumer";
import {boPlsWishHostDecision} from "./bo-pls-wish-host-contract";
const origin="https://bo.staging.pinohouse.art",modePath="/api/bo/pinoria/pls-wish/economy-mode",nativePath="/api/bo/pinoria/person-pls-wish/events";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const invalid=():never=>{throw Error("PERSON_WISH_FACADE_INVALID");};
export const isPersonWishReadPath=(path:string)=>path===modePath||path===nativePath||path.startsWith(nativePath+"/");
export type NativeFacadePlan=Readonly<{kind:"mode";centerId:string}|{kind:"event";centerId:string;plan:PersonWishReadPlan}>;
export function planNativeWishFacade(r:Request,environment:string|undefined):NativeFacadePlan{
 const u=new URL(r.url);
 if(environment!=="staging"||r.method!=="GET"||r.body!==null||r.headers.has("idempotency-key")||u.origin!==origin||u.username||u.password||u.hash||boPlsWishHostDecision(u.hostname,u.pathname,r.method)!=="next")return invalid();
 if(u.pathname===modePath){
  const centerId=u.searchParams.get("centerId");
  if(!centerId||!uuid.test(centerId)||[...u.searchParams.keys()].length!==1)return invalid();
  return Object.freeze({kind:"mode",centerId});
 }
 const plan=planPersonWishRead({url:r.url,method:"GET",environment:"staging",mode:"PERSON"});
 return Object.freeze({kind:"event",centerId:plan.scope.centerId,plan});
}
type CoreRead=(request:BoAccessRequest)=>Promise<BoAccessResponse>;
export async function executeNativeWishFacade(plan:NativeFacadePlan,read:CoreRead):Promise<BoAccessResponse>{
 const modeRequest:BoAccessRequest={method:"GET",path:"pinoria/pls-wish/economy-mode",resource:{centerId:plan.centerId}};
 const first=await read(modeRequest);
 if(first.status!==200)return first;
 const state=parseWishEconomyMode(first,plan.centerId);
 if(plan.kind==="mode")return first;
 const changed=():BoAccessResponse=>({status:409,body:{error:{code:"WISH_ECONOMY_MODE_UNAVAILABLE"}},requestId:first.requestId});
 if(state.mode!=="PERSON")return changed();
 const result=await read(plan.plan.request);
 if(result.status!==200)return result;
 decodePersonWishRead(plan.plan,result);
 const last=await read(modeRequest);
 if(last.status!==200)return last;
 const current=parseWishEconomyMode(last,plan.centerId);
 if(current.mode!==state.mode||current.epoch!==state.epoch)return changed();
 return result;
}
