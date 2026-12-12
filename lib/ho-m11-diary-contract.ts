/** PAP-2706 / PAP-1221: private Founder GLOBAL Diary read parity. No media or writes. */
import {m11LearningId,m11HoLearningPermissions,createM11HoLearningFetcher,m11HoLearningApi} from "./ho-m11-learning-contract";
export const M11_HO_DIARY_PAGE="/ho/learning/diaries",M11_HO_DIARY_API="/api/ho/learning/path-diaries",M11_HO_DIARY_MARKER="x-pino-m11-ho-diary",M11_HO_DIARY_ACTOR="x-pino-expected-actor";
const origin="https://ho.pinohouse.art";
export function m11HoDiaryPermissions(keys:readonly string[]){return keys.includes("learning.diary.global.view")&&m11HoLearningPermissions("missions",keys);}
export function m11HoDiaryPage(q:URLSearchParams){for(const k of q.keys())if(k!=="record"||q.getAll(k).length!==1||!m11LearningId(q.get(k)))return null;return {record:q.get("record")};}
export function targetsM11HoDiaryApi(p:string){let s=p;try{s=decodeURIComponent(s)}catch{}s=s.toLowerCase().replace(/[/]+$/,"");return s===M11_HO_DIARY_API||s.startsWith(M11_HO_DIARY_API+"/");}
export function m11HoDiaryApi(u:URL,m:string){
 if(m!=="GET")return false;
 if(u.pathname===M11_HO_DIARY_API){
  const q=u.searchParams;for(const k of q.keys())if(!["centerId","localDate","limit","offset"].includes(k)||q.getAll(k).length!==1)return false;
  const center=q.get("centerId"),day=q.get("localDate"),limit=q.get("limit"),offset=q.get("offset");
  if(center!==null&&!m11LearningId(center))return false;
  if(day!==null&&(!/^\d{4}-\d{2}-\d{2}$/.test(day)||!Number.isFinite(Date.parse(day+"T00:00:00Z"))||new Date(day+"T00:00:00Z").toISOString().slice(0,10)!==day))return false;
  if(limit!==null&&(!/^[1-9][0-9]{0,2}$/.test(limit)||Number(limit)>100))return false;
  if(offset!==null&&(!/^(0|[1-9][0-9]{0,4})$/.test(offset)||Number(offset)>10000))return false;
  return true;
 }
 if(!u.pathname.startsWith(M11_HO_DIARY_API+"/")||u.search)return false;
 const parts=u.pathname.slice(M11_HO_DIARY_API.length+1).split("/");
 return m11LearningId(parts[0])&&(parts.length===1||parts.length===2&&parts[1]==="mission-links");
}
export function m11HoDiaryRequest(request:Request){
 const u=new URL(request.url),h=request.headers;
 return u.origin===origin&&h.get("host")==="ho.pinohouse.art"&&!u.hash&&!u.username&&!u.password&&!h.has("next-action")&&!h.has("x-pino-staging-core-version")&&m11HoDiaryApi(u,request.method)&&h.get(M11_HO_DIARY_MARKER)==="v1"&&m11LearningId(h.get(M11_HO_DIARY_ACTOR))&&(!h.has("sec-fetch-site")||h.get("sec-fetch-site")==="same-origin")&&(!h.has("origin")||h.get("origin")===origin);
}
export function createM11HoDiaryFetcher(actorId:string,fetcher:typeof fetch=fetch):typeof fetch{
 if(!m11LearningId(actorId))throw Error("Invalid HO Diary actor");
 const mission=createM11HoLearningFetcher("missions",actorId,fetcher);
 return async(input,init)=>{
  if(input instanceof Request)throw Error("Explicit Diary request required");
  const u=new URL(String(input),origin),h=new Headers(init?.headers),m=(init?.method??"GET").toUpperCase();
  if(u.origin!==origin||u.hash||u.username||u.password||m!=="GET"||init?.body!=null||["authorization","cookie","host","x-pino-surface","x-pino-staging-core-version","next-action",M11_HO_DIARY_MARKER,M11_HO_DIARY_ACTOR,"x-pino-m11-ho-learning"].some(k=>h.has(k)))throw Error("Diary request not admitted");
  // The existing Mission catalog read independently proves its own permission.
  if(m11HoLearningApi(u,m)?.kind==="detail")return mission(u.toString(),init);
  if(!m11HoDiaryApi(u,m))throw Error("Diary request not admitted");
  h.set(M11_HO_DIARY_MARKER,"v1");h.set(M11_HO_DIARY_ACTOR,actorId);
  return fetcher(u.toString(),{...init,method:"GET",headers:h,credentials:"same-origin",cache:"no-store",redirect:"error"});
 };
}
