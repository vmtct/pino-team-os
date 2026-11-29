import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {notFound,redirect,forbidden} from "next/navigation";
import {authorizeTosV4Staging,TosV4GateError,type TosV4GateEnv} from "@/lib/tos-v4-staging-gate";
import {TeamAuthError} from "@/lib/team-auth";
import {resolveTosVNextHomeShiftEntry,isTosVNextCenterAuthorized,tosVNextScopedHref} from "@/lib/tos-vnext-canonical-entry";
import TosVNextIntegrationClient from "@/app/prototype/tos-vnext-integration/TosVNextIntegrationClient";

export const dynamic="force-dynamic";
/** PAP-2450 first canonical entry; the existing Core gate remains authoritative. */
export default async function TosCanonicalPage({params,searchParams}:{
 params:Promise<{segments?:string[]}>;searchParams:Promise<Record<string,string|string[]|undefined>>;
}){
 const {segments}=await params;
 const pathname="/tos"+(segments?.length?"/"+segments.join("/"):"");
 const entry=resolveTosVNextHomeShiftEntry(pathname,await searchParams);
 if(!entry)notFound();
 try{
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:TosV4GateEnv};
  const actor=await authorizeTosV4Staging(new Headers(await headers()),env);
  if(!isTosVNextCenterAuthorized(entry.centerId,actor.centers))forbidden();
 }catch(error){
  if(error instanceof TosV4GateError&&error.status===404)notFound();
  if((error instanceof TeamAuthError||error instanceof TosV4GateError)&&error.status===401)redirect("/staff-login");
  if(error instanceof TosV4GateError&&error.code==="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED")redirect("/staff-password/change");
  forbidden();
 }
 if(pathname!==entry.route.path)redirect(tosVNextScopedHref(entry.route.path,entry.centerId));
 return <TosVNextIntegrationClient progressiveHome canonicalEntry={entry}/>;
}
