/** FE-shell-first, source-only and OFF by default. No business API admission. */
import {boProductionNativeReadsEnabled,boProductionNativeReadPath,type BoProductionNativeReadEnv} from "./bo-production-native-read";
import {resolveTosVNextStaticPath,TOS_VNEXT_DEFAULT_PATH} from "./tos-vnext-pathnames";
import {resolveTosVNextHomeShiftEntry} from "./tos-vnext-canonical-entry";
import {decideM11BoNativeRequest,type BoM11NativeEnv,type BoM11NativeDecision} from "./bo-m11-native-be";
import {decideM11TosShiftIngress,type M11TosShiftEnv} from "./tos-m11-native-shift";
import {decideM11ReceptionIngress,type M11ReceptionEnv} from "./tos-m11-native-reception";
export type M11ShellEnv=BoProductionNativeReadEnv&BoM11NativeEnv&M11TosShiftEnv&M11ReceptionEnv;
export const M11_SHELL_FLAG="ho-bo-tos-shell-v1";
export const M11_BO_RENDER_PATH="/bo/m11-shell-render";
export const M11_BO_ROUTE_HEADER="x-pino-m11-bo-route";
export const M11_BO_CENTER_HEADER="x-pino-m11-bo-center";
export const M11_TOS_ROUTE_HEADER="x-pino-m11-tos-route";
export const M11_BO_SHELL_MODULES=[
 ["/bo","Home","Workspace"],
 ["/bo/running-classes","Running Classes","School"],["/bo/missions","Missions","Learning"],
 ["/bo/parents","Parents","School"],["/bo/workforce/staffs","Staff","Workforce"],
 ["/bo/bills","Bills","Finance"],["/bo/workforce-shift-plans","Shift Plans","Workforce"],
 ["/bo/workforce-availability","Staff Availability","Workforce"],["/bo/workforce-assignments","Shift Assignments","Workforce"],
 ["/bo/workforce/timekeeping","Timekeeping","Workforce"],["/bo/payroll-periods","Payroll Periods","Finance"],
 ["/bo/payroll-daily","Daily Payroll","Finance"],["/bo/payroll-exceptions","Payroll Exceptions","Finance"],
 ["/bo/pinoria-avatars","Pinoria Avatar","Pinoria"],["/bo/afterschool-accounts","Afterschool Accounts","School"],
 ["/bo/open-studio-passes","Open Studio Passes","Operations"],["/bo/classroom-diaries","Classroom Diary","School"],
 ["/bo/piner-posts","Posts","Piner App"],["/bo/sales/leads","Leads","Operations"],
 ["/bo/guests","Guests","Operations"],["/bo/mytime-workshops","MyTime Workshops","Operations"],
 ["/bo/enrollments","Enrollments","School"],["/bo/opening-evidence","Opening Evidence","School"],
 ["/bo/pinoria-wish-events","Wish Events","Pinoria"],
] as const;
export function m11BoShellModule(path:string){return M11_BO_SHELL_MODULES.find(([p])=>p===path);}
export function m11BoShellKey(path:string){return path==="/bo"?"overview":path.slice("/bo/".length);}
export function m11BoShellEnabled(env:M11ShellEnv,host:string){
 return host==="bo.pinohouse.art"&&env.APP_ENV==="production"&&env.TEAM_M11_SHELL_ONLY===M11_SHELL_FLAG&&
 (env.BO_UI_ONLY===undefined||env.BO_UI_ONLY==="disabled");
}
export function m11TosShellEnabled(env:M11ShellEnv,host:string){
 return host==="tos.pinohouse.art"&&env.APP_ENV==="production"&&env.TEAM_M11_SHELL_ONLY===M11_SHELL_FLAG&&env.TOS_PRODUCTION_ADMISSION==="m11-shell-only-v1";
}
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function m11ShellCenterQuery(url:URL,rsc:string|null):string|null|undefined{
 const q=new URLSearchParams(url.search);
 if(q.has("_rsc")){
  const v=q.getAll("_rsc");if(rsc!=="1"||v.length!==1||!/^[A-Za-z0-9_-]{1,128}$/.test(v[0]!))return undefined;
  q.delete("_rsc");
 }
 for(const k of q.keys())if(k!=="centerId"||q.getAll(k).length!==1)return undefined;
 const v=q.get("centerId");return v===null?null:uuid.test(v)?v:undefined;
}
export type M11ShellDecision=BoM11NativeDecision|{kind:"tos-native-api"}|{kind:"legacy"}|{kind:"deny"}|{kind:"redirect";path:"/tos"}|{kind:"bo"|"tos";path:string;centerId:string|null};
export function decideM11ShellRequest(request:Request,env:M11ShellEnv):M11ShellDecision{
 const url=new URL(request.url);
 let decoded=url.pathname;try{decoded=decodeURIComponent(decoded)}catch{/* exact path checks below */}
 if(decoded.toLowerCase().replace(/\/+$/,"")===M11_BO_RENDER_PATH)return {kind:"deny"};
 const nativeReception=decideM11ReceptionIngress(request,env);if(nativeReception)return nativeReception;
 const nativeShift=decideM11TosShiftIngress(request,env);if(nativeShift)return nativeShift;
 const native=decideM11BoNativeRequest(request,env);if(native)return native;
 const host=request.headers.get("host")??"";
 // Recognize malformed aliases only to reject; never treat them as a grant.
 const normalizedHost=host.trim().toLowerCase().replace(/:\d+$/,"").replace(/\.$/,"");
 const normalizedPath=decoded.toLowerCase().replace(/\/+$/,"")||"/";
 const bo=m11BoShellModule(url.pathname),tos=resolveTosVNextStaticPath(url.pathname);
 const targetsBo=(url.hostname==="bo.pinohouse.art"||normalizedHost==="bo.pinohouse.art")&&
    m11BoShellEnabled(env,"bo.pinohouse.art")&&!!m11BoShellModule(normalizedPath);
 const targetsTos=(url.hostname==="tos.pinohouse.art"||normalizedHost==="tos.pinohouse.art")&&
    m11TosShellEnabled(env,"tos.pinohouse.art")&&(!!resolveTosVNextStaticPath(normalizedPath)||normalizedPath==="/"||normalizedPath==="/dashboard");
 if((targetsBo||targetsTos)&&(url.host!==host||url.protocol!=="https:"||url.pathname!==normalizedPath))return {kind:"deny"};
 const isBo=m11BoShellEnabled(env,url.hostname)&&!!bo;
 const isTos=m11TosShellEnabled(env,url.hostname)&&(!!tos||url.pathname==="/"||url.pathname==="/dashboard");
 if(!isBo&&!isTos)return {kind:"legacy"};
 if(url.protocol!=="https:"||url.host!==host||url.hostname!==host||url.username||url.password||url.hash||
 !["GET","HEAD"].includes(request.method)||request.headers.has("next-action"))return {kind:"deny"};
 if(isBo&&boProductionNativeReadsEnabled(env,host)&&boProductionNativeReadPath(url.pathname))return {kind:"legacy"};
 const centerId=m11ShellCenterQuery(url,request.headers.get("rsc"));
 if(centerId===undefined)return {kind:"deny"};
 if(isBo)return {kind:"bo",path:url.pathname,centerId};
 if(!tos)return centerId===null?{kind:"redirect",path:"/tos"}:{kind:"deny"};
 // Keep existing canonical scope parser. Dynamic Classroom occurrence routes are not new shell admissions.
 const entry=resolveTosVNextHomeShiftEntry(url.pathname,centerId===null?{}:{centerId});
 return entry?{kind:"tos",path:entry.route.path,centerId}:{kind:"deny"};
}
export type M11ShellCenter={id:string;displayName:string};
export function validateM11ShellCenters(raw:unknown):M11ShellCenter[]|null{
 if(!Array.isArray(raw)||!raw.length||raw.length>100)return null;
 const seen=new Set<string>(),out:M11ShellCenter[]=[];
 for(const c of raw){
  if(!c||typeof c.id!=="string"||!uuid.test(c.id)||seen.has(c.id.toLowerCase())||typeof c.displayName!=="string"||!c.displayName.trim()||c.displayName.length>200)return null;
  seen.add(c.id.toLowerCase());out.push({id:c.id,displayName:c.displayName});
 }
 return out;
}
export function m11SelectCenter(centers:readonly M11ShellCenter[],requested:string|null){
 return requested===null?centers[0]??null:centers.find(c=>c.id===requested)??null;
}
export const M11_TOS_SHELL_TABS={
 shift:[["/tos/shift/today","Today"],["/tos/shift/schedule","Schedule"],["/tos/shift/history","History"],["/tos/shift/income","Income"]],
 reception:[["/tos/reception/overview","Overview"],["/tos/reception/arrivals","Arrivals"],["/tos/reception/pinoria","Pinoria"]],
 station:[["/tos/station/overview","Overview"],["/tos/station/pinoria","Pinoria"],["/tos/station/students","Students"],["/tos/station/devices","Devices"],["/tos/station/tv","TV"]],
 "shift-lead":[[TOS_VNEXT_DEFAULT_PATH["shift-lead"],"Overview"]],
 classroom:[[TOS_VNEXT_DEFAULT_PATH.classroom,"Overview"]],
 training:[["/tos/training/progress","Progress"],["/tos/training/certificates","Certificates"]],
} as const;
