/** PAP-2706 / PAP-2429: exact native Shift scope. A client marker is never authority. */
import {validM11ClassroomQuery} from "./tos-m11-native-classroom";
export const M11_TOS_HOST="tos.pinohouse.art",M11_TOS_ORIGIN="https://"+M11_TOS_HOST;
export const M11_TOS_SHIFT_FLAG="m11-native-shift-v1",M11_TOS_SHIFT_HEADER="x-pino-m11-tos-shift",M11_TOS_CONTEXT_READ_FLAG="m11-context-reads-v1",M11_TOS_STATION_READ_FLAG="m11-station-read-v1",M11_TOS_CLASSROOM_READ_FLAG="m11-classroom-read-v1";
export type M11TosShiftEnv={APP_ENV?:string;TEAM_M11_SHELL_ONLY?:string;TOS_PRODUCTION_ADMISSION?:string;TOS_PRODUCTION_NATIVE_BE?:string;TOS_PRODUCTION_CONTEXT_READS?:string;TOS_PRODUCTION_STATION_READS?:string;TOS_PRODUCTION_CLASSROOM_READS?:string};
export type M11TosShiftScope=Readonly<{actorId:string;staffId:string;centerId:string}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const id=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const obj=(v:unknown):v is Record<string,unknown>=>!!v&&typeof v==="object"&&!Array.isArray(v);
const exact=(v:Record<string,unknown>,required:string[],optional:string[]=[])=>required.every(k=>Object.hasOwn(v,k))&&Object.keys(v).every(k=>required.includes(k)||optional.includes(k));
function date(v:unknown):v is string{if(typeof v!=="string"||!/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v))return false;const t=new Date(v+"T00:00:00Z");return Number.isFinite(t.valueOf())&&t.toISOString().slice(0,10)===v;}
function range(v:Record<string,unknown>){return date(v.startDate)&&date(v.endDate)&&v.startDate<=v.endDate&&Date.parse(v.endDate)-Date.parse(v.startDate)<=62*86400000;}
function int(v:unknown,min:number,max:number){return (typeof v==="number"||typeof v==="string"&&/^(0|[1-9][0-9]*)$/.test(v))&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;}
export function nativeTosShiftEnabled(env:M11TosShiftEnv,host:string){
 return host===M11_TOS_HOST&&env.APP_ENV==="production"&&env.TEAM_M11_SHELL_ONLY==="ho-bo-tos-shell-v1"&&env.TOS_PRODUCTION_ADMISSION==="m11-shell-only-v1"&&env.TOS_PRODUCTION_NATIVE_BE===M11_TOS_SHIFT_FLAG;
}
export function nativeTosContextReadsEnabled(env:M11TosShiftEnv,host:string){return nativeTosShiftEnabled(env,host)&&env.TOS_PRODUCTION_CONTEXT_READS===M11_TOS_CONTEXT_READ_FLAG;}
export function nativeTosStationReadsEnabled(env:M11TosShiftEnv,host:string){return nativeTosShiftEnabled(env,host)&&env.TOS_PRODUCTION_STATION_READS===M11_TOS_STATION_READ_FLAG;}
export function nativeTosClassroomReadsEnabled(env:M11TosShiftEnv,host:string){return nativeTosShiftEnabled(env,host)&&env.TOS_PRODUCTION_CLASSROOM_READS===M11_TOS_CLASSROOM_READ_FLAG;}
export function parseM11TosShiftScope(value:string|null):M11TosShiftScope|null{
 const parts=value?.split(":")??[];return parts.length===3&&parts.every(id)?{actorId:parts[0]!,staffId:parts[1]!,centerId:parts[2]!}:null;
}
export function encodeM11TosShiftScope(scope:M11TosShiftScope):string{
 const v=[scope.actorId,scope.staffId,scope.centerId].join(":");if(!parseM11TosShiftScope(v))throw Error("INVALID_NATIVE_SHIFT_SCOPE");return v;
}
export function m11TosShiftScopeMatches(value:unknown,scope:M11TosShiftScope):boolean{
 return obj(value)&&value.userId===scope.actorId&&value.staffMemberId===scope.staffId&&value.founderMode===false&&Array.isArray(value.centers)&&value.centers.filter(c=>obj(c)&&c.id===scope.centerId).length===1;
}
export function m11TosShiftScope(value:unknown,centerId:string):M11TosShiftScope|null{
 if(!obj(value)||!id(value.userId)||!id(value.staffMemberId)||!id(centerId))return null;
 const scope={actorId:value.userId,staffId:value.staffMemberId,centerId};
 return m11TosShiftScopeMatches(value,scope)?scope:null;
}
/** Same native Core methods; no direct check-in, evidence, exception, or unrelated action aperture. */
export function validM11TosShiftCall(url:URL,method:string,scope:M11TosShiftScope,body:unknown,contextReads=false,stationReads=false,classroomReads=false):boolean{
 if(url.origin!==M11_TOS_ORIGIN||url.username||url.password||url.hash)return false;
 const p=url.pathname;
 if(method==="GET"){
  if([...url.searchParams.keys()].some(k=>url.searchParams.getAll(k).length!==1))return false;
  const q=Object.fromEntries(url.searchParams);
  if(body!==undefined&&(!obj(body)||Object.keys(body).length!==Object.keys(q).length||Object.keys(q).some(k=>String(body[k])!==q[k])))return false;
  if(p==="/api/workforce/context"||p==="/api/workforce/profile")return exact(q,[]);
  if(p==="/api/workforce/training/self")return contextReads&&exact(q,[]);
  if(q.centerId!==scope.centerId)return false;
  if(classroomReads&&validM11ClassroomQuery(p,q,scope.centerId))return true;
  if(p==="/api/tos-learning/pinoria/tv-policies/visible")return stationReads&&exact(q,["centerId"]);
  if(p==="/api/workforce/duty/board")return contextReads&&exact(q,["centerId","workDate"])&&date(q.workDate);
  if(p==="/api/workforce/schedule"||p==="/api/workforce/timekeeping/history")
   return exact(q,["centerId","startDate","endDate"],p.endsWith("/schedule")?["termWeekId"]:[])&&range(q)&&(!Object.hasOwn(q,"termWeekId")||id(q.termWeekId));
  if(p==="/api/workforce/timekeeping/current"||p==="/api/workforce/availability/weeks")return exact(q,["centerId"]);
  if(p==="/api/workforce/availability"||p==="/api/workforce/availability/window")return exact(q,["centerId","termWeekId"])&&id(q.termWeekId);
  if(p==="/api/tos-learning/workforce/payroll/income")return exact(q,["centerId","limit","offset"])&&int(q.limit,1,100)&&int(q.offset,0,100000);
  if(p==="/api/tos-learning/workforce/payroll/income/daily")return exact(q,["centerId","startDate","endDate"])&&range(q);
  return false;
 }
 if(url.search||!obj(body)||body.centerId!==scope.centerId||!id(body.termWeekId))return false;
 if(p==="/api/workforce/availability/draft"&&method==="POST")return exact(body,["centerId","termWeekId"]);
 const common=["centerId","termWeekId","submissionId","expectedVersion"];
 if(!id(body.submissionId)||!Number.isSafeInteger(body.expectedVersion)||Number(body.expectedVersion)<1)return false;
 if(p==="/api/workforce/availability/submit"&&method==="POST")return exact(body,common);
 if(p==="/api/workforce/availability/items"&&method==="PUT"){
  return exact(body,[...common,"items"])&&Array.isArray(body.items)&&body.items.length<=1000&&body.items.every(v=>obj(v)&&exact(v,["workDate","shiftTemplateId"])&&date(v.workDate)&&id(v.shiftTemplateId))&&new Set(body.items.map(v=>v.workDate+":"+v.shiftTemplateId)).size===body.items.length;
 }
 return false;
}
/** Worker/middleware: exact marked requests never fall through to assets. BFF still reauthorizes. */
export function decideM11TosShiftIngress(request:Request,env:M11TosShiftEnv):{kind:"tos-native-api"|"deny"}|null{
 if(!request.headers.has(M11_TOS_SHIFT_HEADER))return null;
 const url=new URL(request.url),scope=parseM11TosShiftScope(request.headers.get(M11_TOS_SHIFT_HEADER));
 if(!scope||!nativeTosShiftEnabled(env,request.headers.get("host")??"")||url.origin!==M11_TOS_ORIGIN||url.hash||url.username||url.password||request.headers.has("next-action")||request.headers.has("x-pino-staging-core-version")||request.headers.has("origin")&&request.headers.get("origin")!==url.origin||request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin")return {kind:"deny"};
 if(request.method==="GET")return {kind:validM11TosShiftCall(url,"GET",scope,undefined,nativeTosContextReadsEnabled(env,url.hostname),nativeTosStationReadsEnabled(env,url.hostname),nativeTosClassroomReadsEnabled(env,url.hostname))?"tos-native-api":"deny"};
 const writes=(url.pathname==="/api/workforce/availability/draft"||url.pathname==="/api/workforce/availability/submit")&&request.method==="POST"||url.pathname==="/api/workforce/availability/items"&&request.method==="PUT";
 return {kind:writes&&!url.search&&request.headers.get("origin")===url.origin?"tos-native-api":"deny"};
}
/** Feature client only; no global transport changes, no fallback to an unmarked request. */
export function createM11TosShiftFetch(scope:M11TosShiftScope,fetcher:typeof fetch=(...a)=>fetch(...a),contextReads=false,stationReads=false,classroomReads=false):typeof fetch{
 const marker=encodeM11TosShiftScope(scope);
 return async(input,init={})=>{
  if(typeof input!=="string"||!input.startsWith("/api/")||input.startsWith("//"))throw Error("INVALID_NATIVE_SHIFT_PATH");
  const url=new URL(input,M11_TOS_ORIGIN),method=init.method??"GET";
  let body:unknown=undefined;
  if(init.body!==undefined&&init.body!==null){if(typeof init.body!=="string")throw Error("INVALID_NATIVE_SHIFT_BODY");body=JSON.parse(init.body);}
  if(!validM11TosShiftCall(url,method,scope,body,contextReads,stationReads,classroomReads))throw Error("INVALID_NATIVE_SHIFT_CALL");
  const headers=new Headers(init.headers);if(method==="GET"&&headers.has("idempotency-key"))throw Error("INVALID_NATIVE_SHIFT_HEADERS");if(headers.has(M11_TOS_SHIFT_HEADER)||headers.has("authorization")||headers.has("cookie"))throw Error("INVALID_NATIVE_SHIFT_HEADERS");
  headers.set(M11_TOS_SHIFT_HEADER,marker);
  return fetcher(input,{...init,headers,credentials:"same-origin",cache:"no-store",redirect:"error"});
 };
}
