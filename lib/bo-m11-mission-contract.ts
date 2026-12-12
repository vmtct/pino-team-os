/** PAP-2706/PAP-1792: exact native C1 reads and narrow Reopen only. */
export const M11_MISSION_PAGE="/bo/missions",M11_MISSION_API="/api/bo/learning/mission-assignments",M11_MISSION_MARKER="x-pino-m11-mission",M11_MISSION_VERSION="c1-v1";
export const M11_MISSION_ACTOR="x-pino-expected-actor",M11_MISSION_LEARNERS="/api/bo/learners";
const UUID="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
export const m11MissionId=(v:unknown):v is string=>typeof v==="string"&&new RegExp("^"+UUID+"$").test(v);
const child=new RegExp("^"+M11_MISSION_API+"/("+UUID+")(?:/(execution|completion-history|diaries|history|reopen))?$");
const integer=(v:string|null,min:number,max:number)=>v===null||/^(0|[1-9][0-9]*)$/.test(v)&&Number.isSafeInteger(Number(v))&&Number(v)>=min&&Number(v)<=max;
export function targetsM11MissionApi(p:string,h:Headers){
 p=p.toLowerCase().replace(/[/]+$/,"");
 const namespace=p===M11_MISSION_API||p.startsWith(M11_MISSION_API+"/");
 return namespace&&(h.has(M11_MISSION_MARKER)||/[/](execution|completion-history|diaries|history|reopen)([/]|$)/.test(p))||p===M11_MISSION_LEARNERS&&h.has(M11_MISSION_MARKER);
}
export function m11MissionPage(p:string,q:URLSearchParams){
 if(p!==M11_MISSION_PAGE)return null;
 for(const k of q.keys())if(!["centerId","record"].includes(k)||q.getAll(k).length!==1||!m11MissionId(q.get(k)))return null;
 return {path:M11_MISSION_PAGE,centerId:q.get("centerId")};
}
export function m11MissionReadApi(u:URL,method:string,selected?:string){
 const p=u.pathname,q=u.searchParams,centerId=q.get("centerId"),list=p===M11_MISSION_API,learners=p===M11_MISSION_LEARNERS,match=child.exec(p),op=match?.[2];
 if(method!=="GET"||!m11MissionId(centerId)||selected!==undefined&&selected!==centerId||!list&&!learners&&!match||op==="reopen")return null;
 const allowed=learners?["centerId","limit","beforeStudentId"]:list?["centerId","studentId","missionId","status","limit","offset"]:op==="history"?["centerId","limit","cursor"]:op==="diaries"||op==="completion-history"?["centerId","limit","offset"]:["centerId"];
 for(const k of q.keys())if(!allowed.includes(k)||q.getAll(k).length!==1)return null;
 if(!integer(q.get("limit"),1,op==="history"?50:100)||!integer(q.get("offset"),0,10000))return null;
 for(const k of ["studentId","missionId","beforeStudentId"])if(q.has(k)&&!m11MissionId(q.get(k)))return null;
 if(q.has("status")&&!["ASSIGNED","CANCELLED"].includes(q.get("status")!)||q.has("cursor")&&!/^[A-Za-z0-9_-]{20,2048}$/.test(q.get("cursor")!))return null;
 return {path:M11_MISSION_PAGE,centerId,assignmentId:match?.[1]??null,operation:learners?"learners":list?"list":op??"detail",permission:"student.mission_assignment.view"};
}
export function validM11MissionReopenBody(raw:unknown,selected?:string){
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return false;
 const b=raw as Record<string,unknown>;
 return Object.keys(b).sort().join(",")==="centerId,expectedVersion,reason"&&m11MissionId(b.centerId)&&(selected===undefined||b.centerId===selected)&&Number.isSafeInteger(b.expectedVersion)&&Number(b.expectedVersion)>=1&&typeof b.reason==="string"&&b.reason===b.reason.trim()&&b.reason.length>=10&&b.reason.length<=500;
}
export function m11MissionReopenRequest(u:URL,method:string,h:Headers,server=true){
 const match=child.exec(u.pathname),key=h.get("idempotency-key")??"";
 return method==="POST"&&!u.search&&match?.[2]==="reopen"&&(!server||h.get("origin")===u.origin)&&/^[A-Za-z0-9][A-Za-z0-9._:-]{7,159}$/.test(key)&&/^application[/]json(?:;|$)/i.test(h.get("content-type")??"")?match[1]!:null;
}
export function m11MissionMarkerValid(h:Headers){return h.get(M11_MISSION_MARKER)===M11_MISSION_VERSION&&m11MissionId(h.get(M11_MISSION_ACTOR));}
