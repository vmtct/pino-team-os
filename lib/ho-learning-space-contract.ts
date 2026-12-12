/** PAP-2371 exact Learning Space namespace, pure host-safe contract. */
export const HO_LEARNING_SPACE_API="/api/ho/learning-spaces";
const root=HO_LEARNING_SPACE_API,id=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export type Route={method:"GET"|"POST"|"PATCH"|"DELETE";suffix:string;kind:"list"|"detail"|"related"|"create"|"update"|"remove"};
export function learningSpaceRoute(path:string,method:string):Route|null{
 if(path===root){if(method==="GET")return {method,suffix:"",kind:"list"};if(method==="POST")return {method,suffix:"",kind:"create"};return null;}
 if(!path.startsWith(root+"/"))return null;
 const suffix=path.slice(root.length),parts=suffix.slice(1).split("/");
 if(!id.test(parts[0]??""))return null;
 if(parts.length===1){if(method==="GET")return {method,suffix,kind:"detail"};if(method==="PATCH")return {method,suffix,kind:"update"};if(method==="DELETE")return {method,suffix,kind:"remove"};}
 if(parts.length===2&&method==="GET"&&(parts[1]==="classes"||parts[1]==="history"))return {method,suffix,kind:"related"};
 return null;
}

/** Canonical Staging navigation state, not authorization. */
export function parseLiveSpaceQuery(params:URLSearchParams):{record?:string}|null{
 const keys=[...params.keys()].filter(k=>!["utm_source","utm_medium","utm_campaign","utm_term","utm_content"].includes(k));
 if(keys.some(k=>k!=="record")||params.getAll("record").length>1)return null;
 const record=params.get("record");
 return record===null?{}:id.test(record)?{record}:null;
}

export function validQuery(u:URL,r:Route){
 const allowed=r.kind==="list"?["q","centerId","status","after","limit"]:r.kind==="related"?["after","limit"]:[];
 for(const k of u.searchParams.keys()){
  const v=u.searchParams.get(k);
  if(v===null||!allowed.includes(k)||u.searchParams.getAll(k).length!==1)return false;
  if(k==="q"&&(v.length>120||[...v].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127)))return false;
  if((k==="centerId"||k==="after")&&!id.test(v)||k==="status"&&!["ACTIVE","INACTIVE","ARCHIVED"].includes(v)||k==="limit"&&(!/^[1-9][0-9]{0,2}$/.test(v)||Number(v)>100))return false;
 }
 return true;
}

export const M11_SPACE_PAGE="/ho/learning-spaces",SPACE_ACTOR_HEADER="x-pino-expected-principal";
export function targetsM11SpaceApi(p:string){try{p=decodeURIComponent(p)}catch{}p=p.toLowerCase();return p===root||p.startsWith(root+"/");}
export function m11SpaceRequest(req:Request,founder:string){
 const u=new URL(req.url),h=req.headers,r=learningSpaceRoute(u.pathname,req.method);
 return !!r&&u.origin==="https://ho.pinohouse.art"&&h.get("host")==="ho.pinohouse.art"&&!u.username&&!u.password&&!u.hash&&!h.has("next-action")&&!h.has("x-pino-staging-core-version")&&id.test(founder)&&h.get(SPACE_ACTOR_HEADER)===founder&&validQuery(u,r)&&(!h.has("sec-fetch-site")||h.get("sec-fetch-site")==="same-origin")&&(!h.has("origin")||h.get("origin")===u.origin)&&(r.method==="GET"?!req.body&&!h.has("idempotency-key"):h.get("origin")===u.origin&&/^application[/]json(?:;|$)/i.test(h.get("content-type")??"")&&/^[!-~]{8,160}$/.test(h.get("idempotency-key")??""));
}
export function createM11SpaceFetcher(actor:string,fetcher:typeof fetch=fetch):typeof fetch{
 if(!id.test(actor))throw Error("Invalid Learning Space actor");const origin="https://ho.pinohouse.art";
 return async(input,init)=>{if(input instanceof Request)throw Error("Explicit request required");const u=new URL(String(input),origin),m=(init?.method??"GET").toUpperCase(),h=new Headers(init?.headers),r=learningSpaceRoute(u.pathname,m);
  if(u.origin!==origin||u.username||u.password||u.hash||h.has("authorization")||h.has("cookie")||h.has(SPACE_ACTOR_HEADER)||!(r&&validQuery(u,r)||m==="GET"&&u.pathname==="/api/bo/centers"&&!u.search))throw Error("Learning Space request not admitted");
  if(r)h.set(SPACE_ACTOR_HEADER,actor);return fetcher(u.toString(),{...init,method:m,headers:h,credentials:"same-origin",cache:"no-store",redirect:"error"});
 };
}
