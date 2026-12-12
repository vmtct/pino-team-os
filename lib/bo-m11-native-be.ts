/** PAP-2706: independently disabled, exact BO native release apertures.
 * Presentation/query admission never substitutes for domain Core authority. */
import {m11BoOperationsTarget,m11BoOperationsPage,m11PayrollReadApi,m11WorkforceNoteRequest} from "./bo-m11-workforce-contract";
import {m11DirectoryReadApi} from "./bo-m11-directory-contract";
import {m11SchoolReadApi,targetsM11IssuedBill} from "./bo-m11-school-contract";
import {M11_STAFF_MARKER,M11_STAFF_VERSION,m11StaffReadApi,targetsM11StaffScopedRead} from "./bo-m11-staff-contract";
import {targetsM11OpeningApi,m11OpeningApi,m11OpeningHeaders} from "./bo-m11-opening-contract";
import {targetsM11PassApi,m11PassMarkerValid,m11PassReadApi,m11PassAssignRequest} from "./bo-m11-pass-contract";
import {targetsM11MissionApi,m11MissionMarkerValid,m11MissionReadApi,m11MissionReopenRequest} from "./bo-m11-mission-contract";
import {m11DiaryReadApi} from "./bo-m11-diary-contract";
import {leadHouseholdRoute} from "./bo-lead-household-route";
import {parseNativeLeadQuery} from "../app/bo/sales/leads/native-lead-query";
import {parseNativePostQuery,nativePostId} from "../app/bo/piner-posts/native-post-query";
import {postDraftRouteDecision} from "./bo-post-draft-host-contract";
import {M11_GUEST_PAGE,M11_PARENT_PAGE,M11_GUEST_API,isM11GuestApi,isM11ParentApi,targetsM11ParentApi,m11GuestParentPageQuery} from "./bo-m11-guest-parent-contract";
export const M11_BO_NATIVE_FLAG="m11-native-be-v1";
export const M11_BO_NATIVE_LEAD_PATH="/bo/sales/leads";
export const M11_BO_NATIVE_LEAD_API="/api/bo/acquisition/households";
export const M11_BO_PROD_HOST="bo.pinohouse.art";
export const M11_BO_NATIVE_POST_PATH="/bo/piner-posts";
export const M11_BO_NATIVE_POST_API="/api/bo/learning/piner-posts";
export type BoM11NativeEnv={APP_ENV?:string;BO_UI_ONLY?:string;TEAM_M11_SHELL_ONLY?:string;BO_PRODUCTION_NATIVE_BE?:string};
export function m11BoNativeBeEnabled(env:BoM11NativeEnv,host:string){
 return host===M11_BO_PROD_HOST&&env.APP_ENV==="production"&&env.TEAM_M11_SHELL_ONLY==="ho-bo-tos-shell-v1"&&env.BO_PRODUCTION_NATIVE_BE===M11_BO_NATIVE_FLAG&&(env.BO_UI_ONLY===undefined||env.BO_UI_ONLY==="disabled");
}
export function exactM11BoNativeOrigin(request:Request,env:BoM11NativeEnv){
 const u=new URL(request.url),host=request.headers.get("host")??"";
 return m11BoNativeBeEnabled(env,host)&&u.origin==="https://"+M11_BO_PROD_HOST&&!u.username&&!u.password&&!u.hash&&!request.headers.has("next-action");
}
function nativeBoPageParams(url:URL,rsc:string|null){
 const q=new URLSearchParams(url.search);
 if(q.has("_rsc")){
  const v=q.getAll("_rsc");
  if(rsc!=="1"||v.length!==1||!/^[A-Za-z0-9_-]{1,128}$/.test(v[0]!))return null;
  q.delete("_rsc");
 }
 return q;
}
export function nativeBoLeadPageQuery(url:URL,rsc:string|null){const q=nativeBoPageParams(url,rsc);return q?parseNativeLeadQuery(q):null;}
export function nativeBoPostPageQuery(url:URL,rsc:string|null){const q=nativeBoPageParams(url,rsc);return q?parseNativePostQuery(q):null;}
/** Exact Post API method and selected Center; feature BFF validates the remainder and reauthorizes. */
export function isM11NativePostApi(url:URL,method:string,selectedCenter?:string){
 const path=url.pathname;
 return (path===M11_BO_NATIVE_POST_API||path.startsWith(M11_BO_NATIVE_POST_API+"/"))&&postDraftRouteDecision(path,method)==="next"&&url.searchParams.getAll("centerId").length===1&&nativePostId(url.searchParams.get("centerId"))&&(selectedCenter===undefined||url.searchParams.get("centerId")===selectedCenter);
}
export function m11NativePostApiAllowed(request:Request,env:BoM11NativeEnv){return isM11NativePostApi(new URL(request.url),request.method)&&decideM11BoNativeRequest(request,env)?.kind==="bo-native-api";}
export function m11NativeGuestApiAllowed(request:Request,env:BoM11NativeEnv){return isM11GuestApi(new URL(request.url),request.method)&&decideM11BoNativeRequest(request,env)?.kind==="bo-native-api";}
export function m11NativeParentApiAllowed(request:Request,env:BoM11NativeEnv){return isM11ParentApi(new URL(request.url),request.method)&&decideM11BoNativeRequest(request,env)?.kind==="bo-native-api";}
export type BoM11NativeDecision={kind:"deny"}|{kind:"bo-native";path:string;centerId:string|null}|{kind:"bo-native-api"};
export function decideM11BoNativeRequest(request:Request,env:BoM11NativeEnv):BoM11NativeDecision|null{
 const u=new URL(request.url),host=request.headers.get("host")??"";
 const normalizedHost=host.trim().toLowerCase().replace(/:\d+$/,"").replace(/\.$/,"");
 if(!m11BoNativeBeEnabled(env,M11_BO_PROD_HOST)||(u.hostname!==M11_BO_PROD_HOST&&normalizedHost!==M11_BO_PROD_HOST))return null;
 let decoded=u.pathname;try{decoded=decodeURIComponent(decoded)}catch{/* exact grammar denies malformed aliases */}
 const normalized=decoded.toLowerCase().replace(/\/+$/,"");
 if(targetsM11OpeningApi(decoded)){
  if(!exactM11BoNativeOrigin(request,env)||u.pathname!==decoded)return {kind:"deny"};
  return m11OpeningApi(u,request.method)&&m11OpeningHeaders(u,request.method,request.headers)?{kind:"bo-native-api"}:{kind:"deny"};
 }
 if(targetsM11PassApi(normalized,request.headers)){
  if(!exactM11BoNativeOrigin(request,env)||u.pathname!==normalized||request.headers.has("x-pino-staging-core-version")||request.headers.has("origin")&&request.headers.get("origin")!==u.origin||request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin"||!m11PassMarkerValid(request.headers))return {kind:"deny"};
  return m11PassReadApi(u,request.method)||m11PassAssignRequest(u,request.method,request.headers)?{kind:"bo-native-api"}:{kind:"deny"};
 }
 if(targetsM11MissionApi(normalized,request.headers)){
  if(!exactM11BoNativeOrigin(request,env)||u.pathname!==normalized||request.headers.has("x-pino-staging-core-version")||request.headers.has("origin")&&request.headers.get("origin")!==u.origin||request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin"||!m11MissionMarkerValid(request.headers))return {kind:"deny"};
  return m11MissionReadApi(u,request.method)||m11MissionReopenRequest(u,request.method,request.headers)?{kind:"bo-native-api"}:{kind:"deny"};
 }
 if(m11BoOperationsTarget(normalized)||targetsM11IssuedBill(u,request.method)||targetsM11StaffScopedRead(u,request.headers,normalized)){
  if(!exactM11BoNativeOrigin(request,env)||u.pathname!==normalized||request.headers.has("x-pino-staging-core-version")||request.headers.has("origin")&&request.headers.get("origin")!==u.origin)return {kind:"deny"};
  if(targetsM11StaffScopedRead(u,request.headers,normalized)&&(request.headers.get(M11_STAFF_MARKER)!==M11_STAFF_VERSION||!m11StaffReadApi(u,request.method)))return {kind:"deny"};
  if(m11StaffReadApi(u,request.method)&&request.headers.get(M11_STAFF_MARKER)===M11_STAFF_VERSION||m11DiaryReadApi(u,request.method)||m11SchoolReadApi(u,request.method)||m11DirectoryReadApi(u,request.method)||m11PayrollReadApi(u,request.method)||m11WorkforceNoteRequest(request))return request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin"?{kind:"deny"}:{kind:"bo-native-api"};
  if(!["GET","HEAD"].includes(request.method))return {kind:"deny"};
  const fetchSite=request.headers.get("sec-fetch-site");
  if(fetchSite&&fetchSite!=="same-origin"&&!(["none","same-site","cross-site"].includes(fetchSite)&&request.headers.get("sec-fetch-mode")==="navigate"))return {kind:"deny"};
  const params=nativeBoPageParams(u,request.headers.get("rsc"));const page=params&&m11BoOperationsPage(u.pathname,params);
  return page?{kind:"bo-native",path:page.path,centerId:page.centerId}:{kind:"deny"};
 }
 const leadPage=normalized===M11_BO_NATIVE_LEAD_PATH;
 const leadApi=normalized===M11_BO_NATIVE_LEAD_API||normalized.startsWith(M11_BO_NATIVE_LEAD_API+"/");
 const postPage=normalized.startsWith(M11_BO_NATIVE_POST_PATH);
 const postApi=normalized.startsWith(M11_BO_NATIVE_POST_API);
 const guestParentPage=[M11_GUEST_PAGE,M11_PARENT_PAGE].some(p=>normalized===p||normalized.startsWith(p+"/"));
 const guestApi=normalized===M11_GUEST_API||normalized.startsWith(M11_GUEST_API+"/");
 const parentApi=targetsM11ParentApi(normalized,request.method);
 if(!leadPage&&!leadApi&&!postPage&&!postApi&&!guestParentPage&&!guestApi&&!parentApi)return null;
 if(!exactM11BoNativeOrigin(request,env)||u.pathname!==normalized)return {kind:"deny"};
 if(guestParentPage){
  if(![M11_GUEST_PAGE,M11_PARENT_PAGE].includes(u.pathname)||!["GET","HEAD"].includes(request.method))return {kind:"deny"};
  const params=nativeBoPageParams(u,request.headers.get("rsc"));const query=params&&m11GuestParentPageQuery(u.pathname,params);
  return query?{kind:"bo-native",path:u.pathname,centerId:query.centerId}:{kind:"deny"};
 }
 if(guestApi||parentApi){
  if(!(guestApi?isM11GuestApi(u,request.method):isM11ParentApi(u,request.method)))return {kind:"deny"};
  if(request.method!=="GET"&&request.headers.get("origin")!==u.origin||request.headers.has("origin")&&request.headers.get("origin")!==u.origin||request.headers.has("sec-fetch-site")&&request.headers.get("sec-fetch-site")!=="same-origin")return {kind:"deny"};
  return {kind:"bo-native-api"};
 }
 if(leadPage||postPage){
  if(!["GET","HEAD"].includes(request.method)||(postPage&&u.pathname!==M11_BO_NATIVE_POST_PATH))return {kind:"deny"};
  const query=leadPage?nativeBoLeadPageQuery(u,request.headers.get("rsc")):nativeBoPostPageQuery(u,request.headers.get("rsc"));
  return query?{kind:"bo-native",path:u.pathname,centerId:query.centerId}:{kind:"deny"};
 }
 if(postApi){
  if(!isM11NativePostApi(u,request.method)||[...u.searchParams.keys()].some(k=>u.searchParams.getAll(k).length!==1))return {kind:"deny"};
  if(request.method!=="GET"&&request.headers.get("origin")!==u.origin)return {kind:"deny"};
  if(request.headers.has("origin")&&request.headers.get("origin")!==u.origin)return {kind:"deny"};
  return {kind:"bo-native-api"};
 }
 const route=leadHouseholdRoute(u.pathname.slice("/api/bo/".length));
 if(!route||route.method!==request.method)return {kind:"deny"};
 if(request.method==="POST"&&request.headers.get("origin")!==u.origin)return {kind:"deny"};
 for(const k of u.searchParams.keys())if(!route.hist||!["limit","cursor"].includes(k)||u.searchParams.getAll(k).length!==1)return {kind:"deny"};
 return {kind:"bo-native-api"};
}
