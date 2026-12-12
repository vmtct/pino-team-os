/** PAP-2706 / PAP-1317: exact private Global Term scope. No TermWeek mutation. */
import {GLOBAL_TERMS_API,GLOBAL_TERMS_PERMISSION,isGlobalTermsRequest} from "./ho-global-terms-contract";
export const M11_HO_TERMS_PAGE="/ho/operating-cycle/global-terms",M11_HO_TERMS_MARKER="x-pino-m11-ho-global-terms",M11_HO_TERMS_ACTOR="x-pino-expected-actor";
const recordId=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export function m11HoTermsPermissions(keys:readonly string[]){return ["team.bo.access",GLOBAL_TERMS_PERMISSION].every(key=>keys.includes(key));}
export function m11HoTermsPage(q:URLSearchParams){for(const k of q.keys())if(k!=="record"||q.getAll(k).length!==1||!recordId(q.get(k)))return null;return {record:q.get("record")};}
export function m11HoTermsApi(p:string,m:string){return isGlobalTermsRequest(p,m)&&(p===GLOBAL_TERMS_API||recordId(p.slice(GLOBAL_TERMS_API.length+1).split("/")[0]));}
export function targetsM11HoTermsApi(p:string){let s=p;try{s=decodeURIComponent(s)}catch{}s=s.toLowerCase().replace(/[/]+$/,"");return s===GLOBAL_TERMS_API||s.startsWith(GLOBAL_TERMS_API+"/");}
export function m11HoTermsRequest(request:Request){
 const u=new URL(request.url),h=request.headers,m=request.method;
 return u.origin==="https://ho.pinohouse.art"&&h.get("host")==="ho.pinohouse.art"&&!u.search&&!u.hash&&!u.username&&!u.password&&!h.has("next-action")&&!h.has("x-pino-staging-core-version")&&m11HoTermsApi(u.pathname,m)&&h.get(M11_HO_TERMS_MARKER)==="v1"&&recordId(h.get(M11_HO_TERMS_ACTOR))&&(!h.has("sec-fetch-site")||h.get("sec-fetch-site")==="same-origin")&&(!h.has("origin")||h.get("origin")===u.origin)&&(m==="GET"||h.get("origin")===u.origin&&/^application[/]json(?:;|$)/i.test(h.get("content-type")??"")&&/^[A-Za-z0-9:_-]{8,120}$/.test(h.get("idempotency-key")??""));
}
export function createM11HoTermsFetcher(actorId:string,fetcher:typeof fetch=fetch):typeof fetch{
 if(!recordId(actorId))throw Error("Invalid HO Global Terms actor");const origin="https://ho.pinohouse.art";
 return async(input,init)=>{if(input instanceof Request)throw Error("Explicit Global Term request required");const u=new URL(String(input),origin),m=(init?.method??"GET").toUpperCase(),h=new Headers(init?.headers);
  if(u.origin!==origin||u.search||u.hash||u.username||u.password||["authorization","cookie","host","x-pino-surface",M11_HO_TERMS_MARKER,M11_HO_TERMS_ACTOR].some(k=>h.has(k))||!m11HoTermsApi(u.pathname,m))throw Error("Global Term request not admitted");
  h.set(M11_HO_TERMS_MARKER,"v1");h.set(M11_HO_TERMS_ACTOR,actorId);
  return fetcher(u.toString(),{...init,method:m,headers:h,credentials:"same-origin",cache:"no-store",redirect:"error"});
 };
}

/** PAP-2706 / PAP-1295: exact read-only Global TermWeek table/drawer/detail.
 * The existing Global TermWeek writer and registration lock remain Staging-only. */
export const M11_HO_TERM_WEEKS_PAGE="/ho/workforce/term-weeks",M11_HO_TERM_WEEKS_API="/api/ho/workforce/global-termweeks",M11_HO_TERM_WEEKS_MARKER="x-pino-m11-ho-termweeks";
export function m11HoTermWeeksPermissions(keys:readonly string[]){return ["team.bo.access","operating_cycle.global_week.lock"].every(key=>keys.includes(key));}
export function m11HoTermWeeksPage(q:URLSearchParams){return m11HoTermsPage(q);}
export function targetsM11HoTermWeeksApi(p:string){let s=p;try{s=decodeURIComponent(s)}catch{}s=s.toLowerCase().replace(/[/]+$/,"");return s===M11_HO_TERM_WEEKS_API||s.startsWith(M11_HO_TERM_WEEKS_API+"/");}
export function m11HoTermWeeksRequest(request:Request){
 const u=new URL(request.url),h=request.headers;
 return u.origin==="https://ho.pinohouse.art"&&h.get("host")==="ho.pinohouse.art"&&u.pathname===M11_HO_TERM_WEEKS_API&&request.method==="GET"&&!u.search&&!u.hash&&!u.username&&!u.password&&!h.has("next-action")&&!h.has("x-pino-staging-core-version")&&h.get(M11_HO_TERM_WEEKS_MARKER)==="v1"&&recordId(h.get(M11_HO_TERMS_ACTOR))&&(!h.has("sec-fetch-site")||h.get("sec-fetch-site")==="same-origin")&&(!h.has("origin")||h.get("origin")===u.origin);
}
export function createM11HoTermWeeksFetcher(actorId:string,fetcher:typeof fetch=fetch):typeof fetch{
 if(!recordId(actorId))throw Error("Invalid HO Global TermWeek actor");
 const origin="https://ho.pinohouse.art";
 return async(input,init)=>{
  if(input instanceof Request)throw Error("Explicit Global TermWeek request required");
  const u=new URL(String(input),origin),h=new Headers(init?.headers),m=(init?.method??"GET").toUpperCase();
  if(u.origin!==origin||u.pathname!==M11_HO_TERM_WEEKS_API||u.search||u.hash||u.username||u.password||m!=="GET"||init?.body!=null||["authorization","cookie","host","x-pino-surface","x-pino-staging-core-version","next-action",M11_HO_TERM_WEEKS_MARKER,M11_HO_TERMS_ACTOR].some(k=>h.has(k)))throw Error("Global TermWeek request not admitted");
  h.set(M11_HO_TERM_WEEKS_MARKER,"v1");h.set(M11_HO_TERMS_ACTOR,actorId);
  return fetcher(u.toString(),{...init,method:"GET",headers:h,credentials:"same-origin",cache:"no-store",redirect:"error"});
 };
}
