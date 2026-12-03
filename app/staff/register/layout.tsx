import type {ReactNode} from "react";
import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {HO_STAGING_HOSTNAME,normalizeHostname} from "@/lib/host-boundary";
import {authorizeStaffRegistrationStage,staffRegistrationStageEnabled,type StaffRegistrationStageEnv} from "@/lib/staff-registration-stage-admission.server";
import {StaffRegistrationStageProvider} from "./StaffRegistrationStageProvider";
export const dynamic="force-dynamic";
export default async function StaffRegistrationLayout({children}:{children:ReactNode}){
 const incoming=new Headers(await headers());
 // The public join host and ordinary local development retain their existing path.
 if(normalizeHostname(incoming.get("host")??"")!==HO_STAGING_HOSTNAME)return children;
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:StaffRegistrationStageEnv};
 if(!staffRegistrationStageEnabled(env,incoming.get("host")??""))notFound();
 await authorizeStaffRegistrationStage(incoming,env).catch(()=>forbidden());
 return <StaffRegistrationStageProvider>{children}</StaffRegistrationStageProvider>;
}
