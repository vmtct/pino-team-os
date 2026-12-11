import { headers } from "next/headers";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { forbidden,notFound } from "next/navigation";
import { hoProductionAccessReadsEnabled,isHoProductionHost,safeHoProductionReturnTo,type HoProductionAdmissionEnv } from "./ho-production-admission";
import { authorizeHoProductionCentersForRender } from "./ho-production-render-auth.server";
import { BoShellGateError } from "./bo-shell-gate";
/** M11 users/audit read-only pages. Staging layout unchanged; BFF rechecks Founder per read. */
export async function hoAccessDirectoryRenderMode(path:"/ho/system/users"|"/ho/system/audit"):Promise<boolean>{
 const requestHeaders=new Headers(await headers());
 if(!isHoProductionHost(requestHeaders.get("host")??""))return false;
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoProductionAdmissionEnv};
 if(!hoProductionAccessReadsEnabled(env))notFound();
 const ret=safeHoProductionReturnTo(requestHeaders.get("x-pino-ho-return-to"),true);
 if(!ret||ret.split("?")[0]!==path)notFound();
 try{await authorizeHoProductionCentersForRender();}
 catch(error){if(error instanceof BoShellGateError&&error.status===404)notFound();forbidden();}
 return true;
}
