/** PAP-2706: exact native Student Reception and Open Studio operations. No Guest/Wish/Core activation. */
import {M11_TOS_ORIGIN,M11_TOS_SHIFT_HEADER,encodeM11TosShiftScope,parseM11TosShiftScope,nativeTosShiftEnabled,type M11TosShiftEnv,type M11TosShiftScope} from "./tos-m11-native-shift";
export const M11_RECEPTION_HEADER="x-pino-m11-tos-reception";
export const M11_RECEPTION_FLAG="m11-native-reception-v1",M11_PASS_WRITE_FLAG="m11-pass-evidence-v1";
export type M11ReceptionEnv=M11TosShiftEnv&{TOS_PRODUCTION_RECEPTION_BE?:string;TOS_PRODUCTION_PASS_WRITE?:string};
export function nativeTosReceptionEnabled(env:M11ReceptionEnv,host:string){return nativeTosShiftEnabled(env,host)&&env.TOS_PRODUCTION_RECEPTION_BE===M11_RECEPTION_FLAG;}
export function nativeTosPassWriteEnabled(env:M11ReceptionEnv,host:string){return nativeTosReceptionEnabled(env,host)&&env.TOS_PRODUCTION_PASS_WRITE===M11_PASS_WRITE_FLAG;}
const root="/api/tos-learning/",arrival=root+"arrival-desk",learners=root+"pinoria/learners/",house=root+"pinoria/house/",pass=root+"open-studio/walkin/";
const id=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,required:string[],optional:string[]=[])=>required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k)||optional.includes(k));
const text=(v:unknown,min:number,max:number)=>typeof v==="string"&&v.trim()===v&&v.length>=min&&v.length<=max;
const version=(v:unknown)=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=1;
const iso=(v:unknown)=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
const day=(v:unknown)=>typeof v==="string"&&/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)&&iso(v+"T00:00:00.000Z");
const key=(v:unknown)=>typeof v==="string"&&/^[A-Za-z0-9._:-]{1,128}$/.test(v);
function pickup(v:unknown){return obj(v)&&exact(v,["relationshipId","relationshipVersion","parentId","personId","personVersion","identityVerified"])&&[v.relationshipId,v.parentId,v.personId].every(id)&&version(v.relationshipVersion)&&version(v.personVersion)&&v.identityVerified===true;}
const pickupScope=["centerId","studentProfileId","expectedVisitId","expectedVersion"];
export function validM11ReceptionCall(url:URL,method:string,scope:M11TosShiftScope,body:unknown,headers:Headers,passWrites:boolean):boolean{
 if(url.origin!==M11_TOS_ORIGIN||url.username||url.password||url.hash)return false;
 const p=url.pathname;
 if(method==="GET"){
  if(headers.has("idempotency-key")||[...url.searchParams.keys()].some(k=>url.searchParams.getAll(k).length!==1))return false;
  const q=Object.fromEntries(url.searchParams);
  if(q.centerId!==scope.centerId||body!==undefined&&(!obj(body)||Object.keys(body).length!==Object.keys(q).length||Object.keys(q).some(k=>String(body[k])!==q[k])))return false;
  if(p===arrival)return exact(q,["centerId","localDate"])&&day(q.localDate);
  if(p===learners+"recent")return exact(q,["centerId"]);
  if(p===learners+"search")return exact(q,["centerId","query"])&&text(q.query,2,120);
  if(p===house+"pickup-options")return exact(q,pickupScope)&&id(q.studentProfileId)&&id(q.expectedVisitId)&&/^[1-9][0-9]*$/.test(q.expectedVersion)&&version(Number(q.expectedVersion));
  if(p===pass+"lookup")return exact(q,["centerId","code"])&&text(q.code,1,30);
  return false;
 }
 if(method!=="POST"||url.search||!key(headers.get("idempotency-key"))||!["application/json"].includes((headers.get("content-type")??"").split(";")[0].trim().toLowerCase())||!obj(body)||body.centerId!==scope.centerId)return false;
 if(p===house+"check-in")return exact(body,["centerId","studentProfileId","checkedInAt"])&&id(body.studentProfileId)&&iso(body.checkedInAt);
 if(p===house+"verified-check-out")return exact(body,[...pickupScope,"checkedOutAt","reason","pickupProof"])&&id(body.studentProfileId)&&id(body.expectedVisitId)&&version(body.expectedVersion)&&iso(body.checkedOutAt)&&text(body.reason,1,500)&&pickup(body.pickupProof);
 if(!passWrites||!text(body.code,1,30))return false;
 if(p===pass+"evidence")return exact(body,["centerId","code","mimeType","base64","capturedWithConsent"])&&body.capturedWithConsent===true&&["image/jpeg","image/png","image/webp"].includes(String(body.mimeType))&&typeof body.base64==="string"&&body.base64.length>=4&&body.base64.length<=Math.ceil(8*1024*1024/3)*4;
 if(p===pass+"consume")return exact(body,["centerId","code","confirmedHolder","evidenceReceiptId"],["shiftId","studentId","manualChildName"])&&body.confirmedHolder===true&&id(body.evidenceReceiptId)&&(body.shiftId===undefined||body.shiftId===null||id(body.shiftId))&&((id(body.studentId)&&body.manualChildName===undefined)||(body.studentId===undefined&&text(body.manualChildName,1,160)));
 return false;
}
export function decideM11ReceptionIngress(request:Request,env:M11ReceptionEnv):{kind:"tos-native-api"|"deny"}|null{
 if(!request.headers.has(M11_RECEPTION_HEADER))return null;
 const u=new URL(request.url),scope=parseM11TosShiftScope(request.headers.get(M11_RECEPTION_HEADER)),host=request.headers.get("host")??"";
 if(!scope||request.headers.has(M11_TOS_SHIFT_HEADER)||!nativeTosReceptionEnabled(env,host)||u.origin!==M11_TOS_ORIGIN||u.username||u.password||u.hash||request.headers.has("next-action")||request.headers.has("x-pino-staging-core-version")||request.headers.has("origin")&&request.headers.get("origin")!==u.origin||request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin")return {kind:"deny"};
 const passWrites=nativeTosPassWriteEnabled(env,host);
 if(request.method==="GET")return {kind:validM11ReceptionCall(u,"GET",scope,undefined,request.headers,passWrites)?"tos-native-api":"deny"};
 const p=u.pathname,write=[house+"check-in",house+"verified-check-out"].includes(p)||passWrites&&[pass+"evidence",pass+"consume"].includes(p);
 return {kind:request.method==="POST"&&write&&!u.search&&key(request.headers.get("idempotency-key"))&&request.headers.get("origin")===u.origin?"tos-native-api":"deny"};
}
export function createM11ReceptionFetch(scope:M11TosShiftScope,passWrites:boolean,fetcher:typeof fetch=(...a)=>fetch(...a)):typeof fetch{
 const marker=encodeM11TosShiftScope(scope);
 return async(input,init={})=>{
  if(typeof input!=="string"||!input.startsWith(root))throw Error("INVALID_RECEPTION_ROUTE");
  const u=new URL(input,M11_TOS_ORIGIN),headers=new Headers(init.headers);
  if(headers.has(M11_RECEPTION_HEADER)||headers.has(M11_TOS_SHIFT_HEADER)||headers.has("authorization")||headers.has("cookie"))throw Error("INVALID_RECEPTION_HEADERS");
  const body=init.body==null?undefined:typeof init.body==="string"?JSON.parse(init.body):null;
  if(!validM11ReceptionCall(u,init.method??"GET",scope,body,headers,passWrites))throw Error("INVALID_RECEPTION_SCOPE");
  headers.set(M11_RECEPTION_HEADER,marker);
  return fetcher(input,{...init,headers,credentials:"same-origin",cache:"no-store",redirect:"error"});
 };
}
