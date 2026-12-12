/** PAP-2706/PAP-1188/PAP-1594: existing Mission Catalog and canonical Path only. */
export const M11_HO_MISSIONS_PAGE="/ho/learning/missions",M11_HO_PATHS_PAGE="/ho/learning/paths",M11_HO_MISSIONS_API="/api/ho/learning/missions",M11_HO_PATHS_API="/api/ho/learning/paths",M11_HO_LEARNING_MARKER="x-pino-m11-ho-learning",M11_HO_LEARNING_ACTOR="x-pino-expected-actor",M11_HO_LEARNING_VERSION="v1";
export type M11HoLearningFeature="missions"|"paths";
const V7="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
export const m11LearningId=(v:unknown):v is string=>typeof v==="string"&&new RegExp("^"+V7+"$").test(v);
export function m11HoLearningFeature(p:string):M11HoLearningFeature|null{return p===M11_HO_MISSIONS_PAGE?"missions":p===M11_HO_PATHS_PAGE?"paths":null;}
export function m11HoLearningPage(p:string,q:URLSearchParams){if(!m11HoLearningFeature(p))return null;for(const k of q.keys())if(k!=="record"||q.getAll(k).length!==1||!m11LearningId(q.get(k)))return null;return {record:q.get("record")};}
export function m11HoLearningPermissions(feature:M11HoLearningFeature,keys:readonly string[]){return ["team.bo.access","catalog.learning.manage",...(feature==="missions"?["catalog.learning.view","learning.mission.manage"]:["bo.operations.view"])].every(k=>keys.includes(k));}
export function targetsM11HoLearningApi(p:string){let s=p;try{s=decodeURIComponent(s)}catch{}s=s.toLowerCase().replace(/[/]+$/,"");return [M11_HO_MISSIONS_API,M11_HO_PATHS_API].some(root=>s===root||s.startsWith(root+"/"));}
const detail=new RegExp("^"+M11_HO_MISSIONS_API+"/("+V7+")(/history)?$");
export function m11HoLearningApi(u:URL,m:string){const p=u.pathname,q=u.searchParams;
 if(p===M11_HO_PATHS_API&&m==="GET"&&!u.search)return {kind:"paths",id:null,corePath:"learning/paths"} as const;
 if(p===M11_HO_MISSIONS_API){
  if(m==="POST"&&!u.search)return {kind:"create",id:null,corePath:"learning/missions"} as const;
  if(m!=="GET")return null;
  for(const k of q.keys())if(!["limit","offset"].includes(k)||q.getAll(k).length!==1)return null;
  const limit=q.get("limit"),offset=q.get("offset");if(limit!==null&&(!/^[1-9][0-9]*$/.test(limit)||Number(limit)>50)||offset!==null&&(!/^(0|[1-9][0-9]*)$/.test(offset)||Number(offset)>=5000))return null;
  return {kind:"list",id:null,corePath:"learning/missions"+u.search} as const;
 }
 const found=detail.exec(p);if(!found)return null;const id=found[1]!,history=Boolean(found[2]);
 if(history){if(m!=="GET")return null;for(const k of q.keys())if(!["limit","cursor"].includes(k)||q.getAll(k).length!==1)return null;const limit=q.get("limit"),cursor=q.get("cursor");if(limit!==null&&(!/^[1-9][0-9]*$/.test(limit)||Number(limit)>50)||cursor!==null&&!/^[A-Za-z0-9_-]{20,2048}$/.test(cursor))return null;return {kind:"history",id,corePath:"learning/missions/"+id+"/history"+u.search} as const;}
 if(u.search||!["GET","PUT"].includes(m))return null;return {kind:m==="GET"?"detail":"update",id,corePath:"learning/missions/"+id} as const;
}
export function m11HoLearningRequest(request:Request){const u=new URL(request.url),h=request.headers,m=request.method;return u.origin==="https://ho.pinohouse.art"&&h.get("host")==="ho.pinohouse.art"&&!u.hash&&!u.username&&!u.password&&!h.has("next-action")&&!h.has("x-pino-staging-core-version")&&m11HoLearningApi(u,m)!==null&&h.get(M11_HO_LEARNING_MARKER)===M11_HO_LEARNING_VERSION&&m11LearningId(h.get(M11_HO_LEARNING_ACTOR))&&(!h.has("sec-fetch-site")||h.get("sec-fetch-site")==="same-origin")&&(!h.has("origin")||h.get("origin")===u.origin)&&(m==="GET"||h.get("origin")===u.origin&&/^application[/]json(?:;|$)/i.test(h.get("content-type")??"")&&/^[A-Za-z0-9][A-Za-z0-9_-]{7,119}$/.test(h.get("idempotency-key")??""));}
/** Adapt only the existing Mission provider lookup to the identical private Founder catalog. */
export function createM11HoLearningFetcher(feature:M11HoLearningFeature,actorId:string,fetcher:typeof fetch=fetch):typeof fetch{
 if(!m11LearningId(actorId))throw Error("Invalid HO Learning actor");const origin="https://ho.pinohouse.art";
 return async(input,init)=>{if(input instanceof Request)throw Error("Explicit Learning request required");const u=new URL(String(input),origin),m=(init?.method??"GET").toUpperCase(),h=new Headers(init?.headers);
  if(u.origin!==origin||u.hash||u.username||u.password||["authorization","cookie","host","x-pino-surface",M11_HO_LEARNING_MARKER,M11_HO_LEARNING_ACTOR].some(k=>h.has(k)))throw Error("Learning origin or actor mismatch");
  const context=m==="GET"&&u.pathname==="/api/bo/context"&&!u.search;
  if(feature==="missions"&&m==="GET"&&(u.pathname==="/api/bo/learning/missions"||new RegExp("^/api/bo/learning/missions/"+V7+"$").test(u.pathname)))u.pathname=u.pathname.replace("/api/bo/","/api/ho/");
  const route=m11HoLearningApi(u,m);if(!context&&(!route||feature==="paths"&&route.kind!=="paths"))throw Error("Learning operation not admitted");
  if(!context){h.set(M11_HO_LEARNING_MARKER,M11_HO_LEARNING_VERSION);h.set(M11_HO_LEARNING_ACTOR,actorId);}
  return fetcher(u.toString(),{...init,method:m,headers:h,credentials:"same-origin",cache:"no-store",redirect:"error"});
 };
}
