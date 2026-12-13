/** PAP-2768: exact synthetic Staging navigation/proof ingress. Never business authority. */
import {PAP2768_STATION_ROUTE,PAP2768_TV_ROUTE} from "./pap2768-student-house-native-route";
import {STUDENT_HOUSE_STAGE_HOST} from "./pap2768-student-house-stage-contract";
export const STUDENT_HOUSE_PROOF_PATH="/api/workforce/student-house-review-admission";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const paths=[PAP2768_STATION_ROUTE,PAP2768_TV_ROUTE,STUDENT_HOUSE_PROOF_PATH] as const;
export function studentHouseIngress(hostname:string,pathname:string,method:string):"next"|"not_found"|null{
 let decoded=pathname;try{decoded=decodeURIComponent(pathname)}catch{}
 const lower=decoded.toLowerCase();
 const base=paths.find(p=>lower===p||lower.startsWith(p+"/"));
 if(!base)return null;
 if(hostname!==STUDENT_HOUSE_STAGE_HOST||pathname!==base)return "not_found";
 return (base===STUDENT_HOUSE_PROOF_PATH?method==="GET":method==="GET"||method==="HEAD")?"next":"not_found";
}
export function isStudentHouseStagePage(path:string){return path===PAP2768_STATION_ROUTE||path===PAP2768_TV_ROUTE;}
/** Syntactic returnTo validation only; server still binds actual configured Center and Staff. */
export function safeStudentHouseReturnTo(pathname:string,q:URLSearchParams):string|null{
 if(pathname===PAP2768_TV_ROUTE)return q.size===0?pathname:null;
 if(pathname!==PAP2768_STATION_ROUTE)return null;
 if(q.size===0)return pathname;
 const center=q.get("centerId");
 return q.size===1&&q.getAll("centerId").length===1&&center&&uuid.test(center)?pathname+"?"+new URLSearchParams({centerId:center}):null;
}
export function studentHouseStageUrl(pathname:string,query:Record<string,string|string[]|undefined>){
 const url=new URL(pathname,"https://"+STUDENT_HOUSE_STAGE_HOST);
 for(const [key,value] of Object.entries(query)){
  if(typeof value==="string")url.searchParams.append(key,value);
  else if(Array.isArray(value))for(const entry of value)url.searchParams.append(key,entry);
 }
 return url;
}
