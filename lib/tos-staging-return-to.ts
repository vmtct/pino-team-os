/** PAP-2450: navigation hints only; never authentication or authorization. */
import {resolveTosVNextHomeShiftEntry,tosVNextScopedHref} from "./tos-vnext-canonical-entry";
import {resolveTosClassroomOpeningPath} from "./tos-vnext-pathnames";
import {resolveAcademyCanonicalPath} from "./pap2821-academy-stage-admission";
import {isStudentHouseStagePage,safeStudentHouseReturnTo} from "./pap2768-student-house-stage-ingress";
export const TOS_STAGING_RETURN_HOST="tos.staging.pinohouse.art";
export function safeTosStagingReturnTo(raw:string|null|undefined):string|null{
 if(!raw||raw.length>1024||/[\\\x00-\x20\x7f#]/.test(raw))return null;
 const separator=raw.indexOf("?");
 const pathname=separator<0?raw:raw.slice(0,separator);
 if(isStudentHouseStagePage(pathname))return safeStudentHouseReturnTo(pathname,new URLSearchParams(separator<0?"":raw.slice(separator+1)));
 if(!/^\/tos(?:\/[a-z-]+)*$/.test(pathname)&&!resolveTosClassroomOpeningPath(pathname)&&!resolveAcademyCanonicalPath(pathname))return null;
 const params=new URLSearchParams(separator<0?"":raw.slice(separator+1));
 for(const key of params.keys())if(key!=="centerId"||params.getAll(key).length!==1)return null;
 const entry=resolveTosVNextHomeShiftEntry(pathname,Object.fromEntries(params));
 return entry?tosVNextScopedHref(entry.route.path,entry.centerId):null;
}
export function tosStagingReturnFromSearch(search:string):string|null{
 const values=new URLSearchParams(search).getAll("returnTo");
 return values.length===1?safeTosStagingReturnTo(values[0]):null;
}
export function tosStagingAuthPath(path:"/staff-login"|"/staff-password/change",raw:string|null|undefined):string{
 const ret=safeTosStagingReturnTo(raw);
 return ret?path+"?"+new URLSearchParams({returnTo:ret}).toString():path;
}
export function tosStagingAuthContinuation(path:"/staff-login"|"/staff-password/change",search:string):string{
 return tosStagingAuthPath(path,tosStagingReturnFromSearch(search));
}
