/** PAP-2488/PAP-2490: authenticated exact HO Staging review, never public intake. */
import {authorizeHoShell,type HoEnv} from "./ho-auth";
import {HO_STAGING_HOSTNAME} from "./host-boundary";
export const STAFF_REGISTRATION_STAGE_PATH="/staff/register";
export type StaffRegistrationStageEnv=Partial<HoEnv>&{STAFF_REGISTRATION_M1_REVIEW?:string};
export function staffRegistrationStageEnabled(env:StaffRegistrationStageEnv,host:string){
 return host===HO_STAGING_HOSTNAME&&env.APP_ENV==="staging"&&env.STAFF_REGISTRATION_M1_REVIEW==="enabled";
}
export async function authorizeStaffRegistrationStage(headers:Headers,env:StaffRegistrationStageEnv){
 if(typeof window!=="undefined"||!staffRegistrationStageEnabled(env,headers.get("host")??"")||!env.PINO_BO_CORE||/(?:^|;\s*)pino_support_session=/.test(headers.get("cookie")??""))throw Error("Staff registration review unavailable");
 const actor=await authorizeHoShell(headers,env as HoEnv);
 if(!actor.entitled||!actor.userId||!actor.permissionKeys.includes("team.bo.access")||!actor.permissionKeys.includes("staff.compensation.manage"))throw Error("Staff registration review denied");
}
