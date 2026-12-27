import {guestSessionAvailable} from "@/lib/tos-entry-reads";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {notFound,redirect,forbidden} from "next/navigation";
import {authorizeTosV4Staging,TosV4GateError,type TosV4GateEnv} from "@/lib/tos-v4-staging-gate";
import {TeamAuthError} from "@/lib/team-auth";
import TosVNextIntegrationClient from "../prototype/tos-vnext-integration/TosVNextIntegrationClient";
import {legacyTosStaffDestination} from "@/lib/pap2914-legacy-tos-staff-entry";
import {TOS_STAGING_RETURN_HOST} from "@/lib/tos-staging-return-to";
export const dynamic="force-dynamic";
/** PAP-2914: authenticated Staff entering the old URL must use canonical Home/Shift navigation. */
export default async function TosV4StagingPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=new Headers(await headers());
 let guestSessionEnabled=false;
 let actor:Awaited<ReturnType<typeof authorizeTosV4Staging>>;
 try{
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:{APP_ENV?:string;TOS_GUEST_HOUSE_MODE?:string}&TosV4GateEnv};
  actor=await authorizeTosV4Staging(incoming,env);
  guestSessionEnabled=guestSessionAvailable(env);
 }catch(error){
  if(error instanceof TosV4GateError&&error.status===404)notFound();
  if((error instanceof TeamAuthError||error instanceof TosV4GateError)&&error.status===401)redirect("/staff-login");
  if(error instanceof TosV4GateError&&error.code==="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED")redirect("/staff-password/change");
  forbidden();
 }
 if(incoming.get("host")===TOS_STAGING_RETURN_HOST&&actor.founderMode!==true){
  const destination=legacyTosStaffDestination(await searchParams,actor);
  if(!destination)forbidden();
  redirect(destination);
 }
 return <TosVNextIntegrationClient progressiveHome guestSessionEnabled={guestSessionEnabled}/>;
}
