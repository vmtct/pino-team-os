import { headers } from "next/headers";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { forbidden,notFound } from "next/navigation";
import { hoProductionAccessReadsEnabled,isHoProductionHost,safeHoProductionReturnTo,type HoProductionAdmissionEnv } from "./ho-production-admission";
import { authorizeHoProductionCentersForRender } from "./ho-production-render-auth.server";
import { BoShellGateError } from "./bo-shell-gate";
/** PAP-1008 / M11 users, roles and audit read-only pages. BFF rechecks Founder per read. */
export async function hoAccessDirectoryRenderMode(path:"/ho/system/users"|"/ho/system/roles"|"/ho/system/audit"):Promise<boolean>{
 const requestHeaders=new Headers(await headers());
 if(!isHoProductionHost(requestHeaders.get("host")??""))return false;
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoProductionAdmissionEnv};
 if(!hoProductionAccessReadsEnabled(env))notFound();
 const ret=safeHoProductionReturnTo(requestHeaders.get("x-pino-ho-return-to"),true);
 if(!ret||ret.split("?")[0]!==path)notFound();
 const permission=path==="/ho/system/users"?"access.user.view":path==="/ho/system/roles"?"access.role.view":"access.audit.view";
 try{const actor=await authorizeHoProductionCentersForRender();if(!actor.permissionKeys.includes(permission))forbidden();}
 catch(error){if(error instanceof BoShellGateError&&error.status===404)notFound();forbidden();}
 return true;
}
