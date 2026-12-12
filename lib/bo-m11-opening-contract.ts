/** PAP-2706/PAP-759: existing scoped opening evidence only. */
import {CHECKLIST_STAGE_RECEIPT,CHECKLIST_STAGE_BYPASS} from "./pap2451-checklist-stage-route";
export const M11_OPENING_PAGE="/bo/opening-evidence",M11_OPENING_API="/api/bo/opening-evidence",M11_OPENING_VIEW="delivery.opening_evidence.view",M11_OPENING_REVIEW="delivery.opening_evidence.review",M11_OPENING_MARKER="x-pino-m11-opening",M11_OPENING_ACTOR="x-pino-expected-actor",M11_OPENING_VERSION="v1";
const V7="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$";
const id=(v:unknown):v is string=>typeof v==="string"&&new RegExp("^"+V7).test(v);
const receipt=(v:unknown):v is string=>id(v)&&v!==CHECKLIST_STAGE_RECEIPT&&v!==CHECKLIST_STAGE_BYPASS;
const date=(v:string)=>/^[0-9]{4}-[0-9]{2}-[0-9]{2}$/.test(v)&&Number.isFinite(Date.parse(v+"T00:00:00Z"))&&new Date(v+"T00:00:00Z").toISOString().slice(0,10)===v;
export function m11OpeningTarget(p:string){return p===M11_OPENING_PAGE||p.startsWith(M11_OPENING_PAGE+"/");}
export function m11OpeningPage(p:string,q:URLSearchParams){
 const detail=p!==M11_OPENING_PAGE,parts=p.slice(M11_OPENING_PAGE.length+1).split("/");
 if(detail&&(!p.startsWith(M11_OPENING_PAGE+"/")||parts.length!==2||!["class","reception"].includes(parts[0]!)||!receipt(parts[1])))return null;
 const center=q.get("centerId"),tab=q.get("tab");for(const k of q.keys())if(!(detail?["centerId","tab"]:["centerId"]).includes(k)||q.getAll(k).length!==1)return null;
 if(center!==null&&!id(center)||detail&&!id(center)||tab!==null&&!["overview","evidence","history"].includes(tab))return null;
 return {path:M11_OPENING_PAGE,centerId:center};
}
export function targetsM11OpeningApi(p:string){let s=p;try{s=decodeURIComponent(s)}catch{}s=s.toLowerCase().replace(/[/]+$/,"");return s===M11_OPENING_API||s.startsWith(M11_OPENING_API+"/");}
export function m11OpeningApi(u:URL,method:string){
 const p=u.pathname,q=u.searchParams,centerId=q.get("centerId"),list=p===M11_OPENING_API&&method==="GET";
 const parts=p.slice(M11_OPENING_API.length+1).split("/");
 const subject=parts[0],r=parts[1];
 const validSubject=p.startsWith(M11_OPENING_API+"/")&&["CLASS","RECEPTION"].includes(subject!)&&receipt(r);
 const detail=validSubject&&parts.length===2&&method==="GET",photo=validSubject&&parts.length===4&&parts[2]==="photo"&&id(parts[3])&&method==="GET",review=validSubject&&parts.length===3&&parts[2]==="review"&&method==="POST";
 if(!list&&!detail&&!photo&&!review)return null;
 const keys=list?["centerId","offset","limit","status","subjectType","search","startDate","endDate"]:review?[]:["centerId"];
 for(const k of q.keys())if(!keys.includes(k)||q.getAll(k).length!==1)return null;
 if(!review&&!id(centerId))return null;
 if(list){
  const limit=q.get("limit"),offset=q.get("offset"),start=q.get("startDate"),end=q.get("endDate"),search=q.get("search");
  if(limit!==null&&(!/^[1-9][0-9]*$/.test(limit)||Number(limit)>50)||offset!==null&&(!/^(0|[1-9][0-9]*)$/.test(offset)||Number(offset)>100000)||start!==null&&!date(start)||end!==null&&!date(end)||start!==null&&end!==null&&start>end||search!==null&&(search.length>120||/[\u0000-\u001f\u007f]/.test(search)))return null;
  if(q.has("status")&&!["PENDING","APPROVED","REJECTED"].includes(q.get("status")!)||q.has("subjectType")&&!["CLASS","RECEPTION"].includes(q.get("subjectType")!))return null;
 }
 return {centerId,kind:list?"list":detail?"detail":photo?"photo":"review",subjectType:list?null:subject as "CLASS"|"RECEPTION",receiptId:list?null:r!} as const;
}
export function m11OpeningReviewBody(raw:unknown){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))throw Error("Invalid review");const b=raw as Record<string,unknown>;
 if(Object.keys(b).some(k=>!["centerId","expectedVersion","roundId","verdict","reason","requestKey"].includes(k))||!id(b.centerId)||!id(b.roundId)||!id(b.requestKey)||!Number.isSafeInteger(b.expectedVersion)||Number(b.expectedVersion)<1||!["APPROVED","REJECTED"].includes(String(b.verdict))||b.reason!==undefined&&(typeof b.reason!=="string"||b.reason.length>1000)||b.verdict==="REJECTED"&&(typeof b.reason!=="string"||b.reason.trim().length<8))throw Error("Invalid review");
 return b as {centerId:string;expectedVersion:number;roundId:string;requestKey:string;verdict:"APPROVED"|"REJECTED";reason?:string};
}
export function m11OpeningHeaders(u:URL,method:string,h:Headers){return h.get(M11_OPENING_MARKER)===M11_OPENING_VERSION&&id(h.get(M11_OPENING_ACTOR))&&!h.has("x-pino-staging-core-version")&&(!h.has("sec-fetch-site")||h.get("sec-fetch-site")==="same-origin")&&(!h.has("origin")||h.get("origin")===u.origin)&&(method==="GET"||h.get("origin")===u.origin&&/^application[/]json(?:;|$)/i.test(h.get("content-type")??""));}
export function openingPageQuery(raw:Record<string,string|string[]|undefined>){const q=new URLSearchParams();for(const [k,v] of Object.entries(raw)){if(v===undefined)continue;if(typeof v!=="string")return null;q.set(k,v);}return q;}
export function createM11OpeningFetcher(centerId:string,actorId:string,fetcher:typeof fetch=fetch):typeof fetch{
 if(!id(centerId)||!id(actorId))throw Error("Invalid Opening context");const origin="https://bo.pinohouse.art";
 return async(input,init)=>{
  if(input instanceof Request)throw Error("Explicit Opening request required");const u=new URL(String(input),origin),method=(init?.method??"GET").toUpperCase(),h=new Headers(init?.headers);
  if(u.origin!==origin||u.hash||u.username||u.password||h.has("authorization")||h.has("cookie")||h.has(M11_OPENING_MARKER)||h.has(M11_OPENING_ACTOR))throw Error("Opening origin or identity mismatch");
  const scope=m11OpeningApi(u,method);if(!scope)throw Error("Opening operation not admitted");
  if(scope.kind==="review"?typeof init?.body!=="string"||m11OpeningReviewBody(JSON.parse(init.body)).centerId!==centerId:scope.centerId!==centerId)throw Error("Opening Center mismatch");
  h.set(M11_OPENING_MARKER,M11_OPENING_VERSION);h.set(M11_OPENING_ACTOR,actorId);
  return fetcher(u.toString(),{...init,method,headers:h,credentials:"same-origin",cache:"no-store",redirect:"error"});
 };
}
