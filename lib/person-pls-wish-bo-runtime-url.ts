// PAP-2032: native read descriptors map to the existing same-origin BO facade only.
import {planPersonWishRead,type PersonWishReadPlan} from "./person-pls-wish-bo-read-contract";
const origin="https://bo.staging.pinohouse.art";
const prefix="pinoria/person-pls-wish/events",root="/api/bo/"+prefix;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fail=():never=>{throw Error("WISH_RUNTIME_READ_INVALID");};
export function wishEconomyModeUrl(centerId:string){
 if(!uuid.test(centerId))return fail();
 return "/api/bo/pinoria/pls-wish/economy-mode?"+new URLSearchParams({centerId});
}
export function nativeWishFacadeUrl(request:PersonWishReadPlan["request"]){
 if(request.method!=="GET"||Object.keys(request.resource).length!==1||!uuid.test(request.resource.centerId))return fail();
 const q=new URLSearchParams({centerId:request.resource.centerId});
 let path=root;
 if(request.path===prefix){
  if(!("body" in request)||!request.body||Object.keys(request.body).some(k=>!["limit","personId","before"].includes(k)))return fail();
  q.set("limit",String(request.body.limit));
  if(request.body.personId!==undefined)q.set("personId",request.body.personId);
  if(request.body.before!==undefined){
   if(Object.keys(request.body.before).length!==2)return fail();
   q.set("beforeCreatedAt",request.body.before.createdAt);q.set("beforeEventId",request.body.before.eventId);
  }
 }else{
  if("body" in request||!request.path.startsWith(prefix+"/"))return fail();
  const eventId=request.path.slice(prefix.length+1);
  if(!uuid.test(eventId))return fail();
  path+="/"+eventId;
 }
 const url=path+"?"+q;
 planPersonWishRead({url:origin+url,method:"GET",environment:"staging",mode:"PERSON"});
 return url;
}
// PAP-2032: the PERSON reward reader accepts only the exact historical event
// detail and ordinal media descriptors. Never forward arbitrary provider paths.
export function nativeWishRewardFacadeRequest(request:Readonly<{method:"GET";path:string;resource:Readonly<{centerId:string}>}>,actorId:string){
 if(Object.keys(request).length!==3||request.method!=="GET"||Object.keys(request.resource).length!==1||!uuid.test(request.resource.centerId)||!uuid.test(actorId)||!request.path.startsWith(prefix+"/"))return fail();
 const parts=request.path.slice(prefix.length+1).split("/");
 if(!uuid.test(parts[0]??""))return fail();
 let url:string;
 if(parts.length===1)url=nativeWishFacadeUrl(request);
 else{
  if(parts.length!==3||parts[1]!=="reward-media"||!/^(?:[1-9]|10)$/.test(parts[2]??""))return fail();
  url=root+"/"+parts.join("/")+"?"+new URLSearchParams({centerId:request.resource.centerId});
 }
 return {url,init:{method:"GET" as const,redirect:"error" as const,headers:{"x-pino-expected-actor":actorId}}};
}
