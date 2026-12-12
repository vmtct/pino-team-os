/** PAP-2706/PAP-1422: exact native HO Bills. No generic HO API aperture. */
import {HO_BILLS_API,isHoBillsRequest} from "./ho-bills-contract";
export const M11_HO_BILLS_PAGE="/ho/billing/bills",M11_HO_BILLS_MARKER="x-pino-m11-ho-bills",M11_HO_BILLS_ACTOR="x-pino-expected-actor",M11_HO_BILLS_VERSION="v1";
const id=(v:unknown):v is string=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export function m11HoBillsPage(q:URLSearchParams){for(const k of q.keys())if(k!=="record"||q.getAll(k).length!==1||!id(q.get(k)))return null;return {record:q.get("record")};}
export function m11HoBillsApi(p:string,m:string){if(!isHoBillsRequest(p,m))return false;return p===HO_BILLS_API||id(p.slice(HO_BILLS_API.length+1).split("/")[0]);}
export function targetsM11HoBillsApi(p:string){let s=p;try{s=decodeURIComponent(s)}catch{}s=s.toLowerCase().replace(/[/]+$/,"");return s===HO_BILLS_API||s.startsWith(HO_BILLS_API+"/");}
export function m11HoBillsRequest(request:Request){const u=new URL(request.url),h=request.headers,m=request.method;return u.origin==="https://ho.pinohouse.art"&&h.get("host")==="ho.pinohouse.art"&&!u.search&&!u.hash&&!u.username&&!u.password&&!h.has("next-action")&&!h.has("x-pino-staging-core-version")&&m11HoBillsApi(u.pathname,m)&&h.get(M11_HO_BILLS_MARKER)===M11_HO_BILLS_VERSION&&id(h.get(M11_HO_BILLS_ACTOR))&&(!h.has("sec-fetch-site")||h.get("sec-fetch-site")==="same-origin")&&(!h.has("origin")||h.get("origin")===u.origin)&&(m==="GET"||h.get("origin")===u.origin&&/^application[/]json(?:;|$)/i.test(h.get("content-type")??"")&&/^[A-Za-z0-9_-]{8,120}$/.test(h.get("idempotency-key")??""));}
export function createM11HoBillsFetcher(actorId:string,fetcher:typeof fetch=fetch):typeof fetch{
 if(!id(actorId))throw Error("Invalid HO Bills actor");const origin="https://ho.pinohouse.art";
 return async(input,init)=>{if(input instanceof Request)throw Error("Explicit Bills request required");const u=new URL(String(input),origin),m=(init?.method??"GET").toUpperCase(),h=new Headers(init?.headers);
  if(u.origin!==origin||u.search||u.hash||u.username||u.password||h.has("authorization")||h.has("cookie")||h.has(M11_HO_BILLS_MARKER)||h.has(M11_HO_BILLS_ACTOR))throw Error("Bills origin or actor mismatch");
  const context=m==="GET"&&u.pathname==="/api/bo/context";if(!context&&!m11HoBillsApi(u.pathname,m))throw Error("Bills operation not admitted");
  if(!context){h.set(M11_HO_BILLS_MARKER,M11_HO_BILLS_VERSION);h.set(M11_HO_BILLS_ACTOR,actorId);}
  return fetcher(u.toString(),{...init,method:m,headers:h,credentials:"same-origin",cache:"no-store",redirect:"error"});
 };
}
