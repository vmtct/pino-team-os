/** M11 source inventory, never a permission grant or release/admission receipt.
 * A host route returning "next" is not evidence of native module/action parity.
 * The two pilot routes keep their existing exact read-only authority. M26 remains unlocked.
 */
import {boStagingAdmittedRoutes} from "../app/bo/architecture/bo-staging-route-policy";
import {decideHostBoundary} from "./host-boundary";
import {boProductionNativeReadPath} from "./bo-production-native-read";
import {resolveTosVNextHomeShiftEntry} from "./tos-vnext-canonical-entry";
import {TOS_VNEXT_DEFAULT_PATH} from "./tos-vnext-pathnames";
const boCandidatePaths=[
 "/bo/running-classes","/bo/missions","/bo/parents","/bo/workforce/staffs","/bo/bills",
 "/bo/workforce-shift-plans","/bo/workforce-availability","/bo/workforce-assignments","/bo/workforce/timekeeping",
 "/bo/payroll-periods","/bo/payroll-daily","/bo/payroll-exceptions","/bo/pinoria-avatars","/bo/afterschool-accounts",
 "/bo/open-studio-passes","/bo/classroom-diaries","/bo/piner-posts","/bo/sales/leads","/bo/guests",
 "/bo/mytime-workshops","/bo/enrollments","/bo/opening-evidence","/bo/pinoria-wish-events",
] as const;
export function m11BoSourceInventory(){
 const actual=[...boStagingAdmittedRoutes].sort();
 if(actual.length!==boCandidatePaths.length||actual.some((v,i)=>v!==[...boCandidatePaths].sort()[i]))throw Error("M11_BO_INVENTORY_DRIFT");
 return boCandidatePaths.map(path=>{
  const staging=decideHostBoundary("bo.staging.pinohouse.art",path,"GET").action;
  const production=decideHostBoundary("bo.pinohouse.art",path,"GET").action;
  if(staging!=="next"||(production!=="next"&&production!=="not_found"))throw Error("M11_BO_HOST_DRIFT");
  const existingPilot=boProductionNativeReadPath(path);
  if(existingPilot&&production!=="next")throw Error("M11_BO_PILOT_DRIFT");
  return {path,method:"GET" as const,sourcePage:"app"+path+"/page.tsx",staging,production,
    disposition:existingPilot?"EXISTING_READ_PILOT":production==="not_found"?"HOST_DENIED":"LEGACY_HOST_ONLY",
    productScopeLocked:false,coreActionParityVerified:false,hostedAuthorized:false,productionAuthorized:false};
 });
}
/** Known source blockers from actual mounted components; no claim that absence in this
 * list means a domain is fully qualified. Each app still requires PAP-948 evidence. */
const tosRemaining={
 shift:["VERSION_PINNED_CAMERA_CHECKOUT_AND_WRITE_READBACK"],
 reception:["GUEST_HOUSE_STAGE_ONLY","ARRIVAL_PICKUP_WISH_AND_HANDOVER_AUTH_READBACK"],
 station:["STAFF_STATION_OPS_READ_MODEL_UNWIRED","WARDROBE_DEVICE_COMMANDS_UNVERIFIED"],
 "shift-lead":["HANDOFF_CLOSEOUT_COMMAND_DISABLED"],
 classroom:["DIARY_OPEN_CLOSE_CHECKLIST_AUTH_READBACK"],
 training:["TRAINING_V5_AVAILABILITY_AND_ASSIGNMENT_QUALIFICATION_READBACK"],
} as const;
export function m11TosSourceInventory(syntheticCenter:string){
 return Object.entries(TOS_VNEXT_DEFAULT_PATH).map(([app,path])=>{
  const entry=resolveTosVNextHomeShiftEntry(path,{centerId:syntheticCenter});
  return {app,path,method:"GET" as const,stageEntry:entry?.route.app===app,
    stageHost:decideHostBoundary("tos.staging.pinohouse.art",path,"GET").action,
    productionHost:decideHostBoundary("tos.pinohouse.art",path,"GET").action,
    remaining:tosRemaining[app as keyof typeof tosRemaining],
    functionalParityVerified:false,hostedAuthorized:false,productionAuthorized:false};
 });
}
