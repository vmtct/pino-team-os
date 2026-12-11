/** Source-only MVP scope. This is presentation scope, never ACL or hosted admission. */
const retiredBoUi = ["/bo/content", "/bo/system/policies", "/bo/training/builder"] as const;
export function isBoM11RetiredUiPath(pathname:string):boolean {
 let normalized:string;
 try { normalized=decodeURIComponent(pathname).toLowerCase(); }
 catch { normalized=pathname.toLowerCase(); }
 return retiredBoUi.some(path=>normalized===path||normalized.startsWith(path+"/"));
}
export function isTosM11ProductionContext(host:string,env:{APP_ENV?:string;TOS_PRODUCTION_ADMISSION?:string}):boolean {
 return host==="tos.pinohouse.art"&&env.APP_ENV==="production"&&env.TOS_PRODUCTION_ADMISSION==="m11-six-app-v1";
}
/** Required app names, not a claim that their mounted real runtime is qualified. */
export const M11_TOS_REQUIRED_APPS=["shift","reception","station","shift-lead","classroom","training"] as const;
export const M11_SCOPE="ho-bo-tos-mvp-v1";
