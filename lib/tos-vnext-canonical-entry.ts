/** PAP-2450: exact canonical navigation for Home and six apps; syntax is not authorization. */
import {resolveTosVNextStaticPath,tosVNextTabPath,type TosVNextStaticRoute,type TosVNextStaticPath,resolveTosClassroomOpeningPath,type TosClassroomOpeningRoute,type TosClassroomOpeningPath} from "./tos-vnext-pathnames";

type HomeShiftRoute=TosVNextStaticRoute;
export type TosShiftTab=Extract<HomeShiftRoute,{app:"shift"}>["tab"];

export type TosVNextHomeShiftEntry={route:HomeShiftRoute|(TosClassroomOpeningRoute&{tab:null});centerId:string|null};
/** Staff app entries and occurrence opening require an explicit Center, not a default. */
export function requiresExplicitTosCenter(route:TosVNextStaticRoute|TosClassroomOpeningRoute):boolean{
 return "view" in route||(route.app!=="home"&&route.app!=="shift"&&route.app!=="classroom");
}
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function resolveTosVNextHomeShiftEntry(pathname:string,query:Record<string,string|string[]|undefined>):TosVNextHomeShiftEntry|null{
 if(Object.keys(query).some(key=>key!=="centerId"))return null;
 const center=query.centerId;
 if(center!==undefined&&(typeof center!=="string"||!UUID.test(center)))return null;
 const opening=resolveTosClassroomOpeningPath(pathname);
 if(opening)return typeof center==="string"?{route:{...opening,tab:null},centerId:center}:null;
 const route=resolveTosVNextStaticPath(pathname);
 if(!route)return null;
 if(requiresExplicitTosCenter(route)&&typeof center!=="string")return null;
 return {route,centerId:center??null};
}
export function isTosVNextCenterAuthorized(centerId:string|null,centers:unknown):boolean{
 return Array.isArray(centers)&&(centerId===null||centers.some(c=>c&&typeof c==="object"&&c.id===centerId));
}
export function tosVNextScopedHref(path:TosVNextStaticPath|TosClassroomOpeningPath,centerId:string|null):string{
 const opening=resolveTosClassroomOpeningPath(path);
 const route=opening??resolveTosVNextStaticPath(path);
 if(!route||route.path!==path||(requiresExplicitTosCenter(route)&&centerId===null)||(centerId!==null&&!UUID.test(centerId)))throw Error("Invalid TOS route scope");
 return path+(centerId?"?"+new URLSearchParams({centerId}).toString():"");
}
export function tosShiftCanonicalPath(tab:string):TosVNextStaticPath|null{
 return tosVNextTabPath("shift",tab as TosShiftTab);
}
