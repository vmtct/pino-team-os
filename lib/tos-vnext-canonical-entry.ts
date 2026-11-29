/** PAP-2450: first runtime adapter for Home and Ca Làm; syntax is not authorization. */
import {resolveTosVNextStaticPath,tosVNextTabPath,type TosVNextStaticRoute,type TosVNextStaticPath} from "./tos-vnext-pathnames";

type HomeShiftRoute=Extract<TosVNextStaticRoute,{app:"home"|"shift"}>;
export type TosShiftTab=Extract<HomeShiftRoute,{app:"shift"}>["tab"];
export type TosVNextHomeShiftEntry={route:HomeShiftRoute;centerId:string|null};
const UUID=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function resolveTosVNextHomeShiftEntry(pathname:string,query:Record<string,string|string[]|undefined>):TosVNextHomeShiftEntry|null{
 const route=resolveTosVNextStaticPath(pathname);
 if(!route||(route.app!=="home"&&route.app!=="shift"))return null;
 if(Object.keys(query).some(key=>key!=="centerId"))return null;
 const center=query.centerId;
 if(center!==undefined&&(typeof center!=="string"||!UUID.test(center)))return null;
 return {route,centerId:center??null};
}
export function isTosVNextCenterAuthorized(centerId:string|null,centers:unknown):boolean{
 return Array.isArray(centers)&&(centerId===null||centers.some(c=>c&&typeof c==="object"&&c.id===centerId));
}
export function tosVNextScopedHref(path:TosVNextStaticPath,centerId:string|null):string{
 const route=resolveTosVNextStaticPath(path);
 if(!route||route.path!==path||(centerId!==null&&!UUID.test(centerId)))throw Error("Invalid TOS route scope");
 return path+(centerId?"?"+new URLSearchParams({centerId}).toString():"");
}
export function tosShiftCanonicalPath(tab:string):TosVNextStaticPath|null{
 return tosVNextTabPath("shift",tab as TosShiftTab);
}
