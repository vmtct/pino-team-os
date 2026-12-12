/** PAP-2706/PAP-1220: exact existing Center/Path-authorized Diary reader and linked Mission projection. */
import {m11TimekeepingDate} from "./bo-m11-timekeeping-contract";
export const M11_DIARY_PAGE="/bo/classroom-diaries",M11_DIARY_API="/api/bo/learning/path-diaries";
const UUID="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const id=(v:unknown):v is string=>typeof v==="string"&&new RegExp("^"+UUID+"$").test(v);
const detail=new RegExp("^"+M11_DIARY_API+"/"+UUID+"(?:/mission-links)?$");
export function targetsM11DiaryApi(p:string){return p===M11_DIARY_API||p.startsWith(M11_DIARY_API+"/");}
export function m11DiaryPage(p:string,q:URLSearchParams){
 if(p!==M11_DIARY_PAGE)return null;
 for(const k of q.keys())if(!["centerId","record"].includes(k)||q.getAll(k).length!==1||!id(q.get(k)))return null;
 return {path:M11_DIARY_PAGE,centerId:q.get("centerId")};
}
const integer=(v:string|null,min:number,max:number)=>v===null||/^(0|[1-9][0-9]*)$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
export function m11DiaryReadApi(u:URL,method:string,selected?:string){
 const p=u.pathname,q=u.searchParams,centerId=q.get("centerId"),list=p===M11_DIARY_API;
 if(method!=="GET"||!id(centerId)||selected!==undefined&&selected!==centerId||!list&&!detail.test(p))return null;
 for(const k of q.keys())if(!(list?["centerId","localDate","limit","offset"]:["centerId"]).includes(k)||q.getAll(k).length!==1)return null;
 if(list&&(!m11TimekeepingDate(q.get("localDate"))||!integer(q.get("limit"),1,100)||!integer(q.get("offset"),0,10000)))return null;
 return {path:M11_DIARY_PAGE,centerId,permission:"session.roster.view"};
}
/** Actual pinned Core PAP-1254 link reader already supplies source-owned code/name. No catalog lookup/grant. */
export async function readM11DiaryMissionLabels(fetcher:typeof fetch,rows:readonly {id:string;centerId:string}[],centerId:string,signal:AbortSignal){
 if(!id(centerId)||rows.length>400||new Set(rows.map(r=>r.id)).size!==rows.length||rows.some(r=>!id(r.id)||r.centerId!==centerId))throw Error("Invalid Diary projection scope");
 const result=new Map<string,string>();let cursor=0;
 const worker=async()=>{while(cursor<rows.length){const row=rows[cursor++]!;signal.throwIfAborted();
  const response=await fetcher(M11_DIARY_API+"/"+row.id+"/mission-links?centerId="+centerId,{method:"GET",cache:"no-store",signal});
  if(!response.ok)throw Error("Diary Mission link unavailable ("+response.status+")");
  const body=await response.json() as {data?:unknown};signal.throwIfAborted();
  const links=body?.data;if(!Array.isArray(links)||links.length>100)throw Error("Invalid Diary Mission links");
  const seen=new Set<string>(),missions=new Map<string,string>();
  for(const link of links){if(!link||typeof link!=="object"||!id(link.id)||seen.has(link.id)||link.diaryId!==row.id||!id(link.missionId)||!id(link.linkedByUserId)||link.assignmentId!==null&&!id(link.assignmentId)||typeof link.linkedAt!=="string"||!Number.isFinite(Date.parse(link.linkedAt))||typeof link.missionCode!=="string"||!link.missionCode.trim()||link.missionCode.length>200||typeof link.missionName!=="string"||!link.missionName.trim()||link.missionName.length>1000||!["ACTIVE","INACTIVE"].includes(link.missionStatus))throw Error("Invalid Diary Mission relation");
   seen.add(link.id);const label=link.missionCode+" \u2014 "+link.missionName;if(missions.has(link.missionId)&&missions.get(link.missionId)!==label)throw Error("Conflicting Mission relation");missions.set(link.missionId,label);}
  result.set(row.id,missions.size?[...missions.values()].join(" \u00b7 "):"Ch\u01b0a li\u00ean k\u1ebft nhi\u1ec7m v\u1ee5");
 }};
 await Promise.all(Array.from({length:Math.min(6,rows.length)},worker));if(result.size!==rows.length)throw Error("Incomplete Diary relation projection");return result;
}
