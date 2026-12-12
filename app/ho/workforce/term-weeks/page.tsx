import {headers} from "next/headers";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {forbidden,notFound} from "next/navigation";
import {HO_PRODUCTION_HOSTNAME,hoProductionNativeBeEnabled,hoProductionAccessReadsEnabled,type HoProductionAdmissionEnv} from "@/lib/ho-production-admission";
import {authorizeHoProductionCentersForRender} from "@/lib/ho-production-render-auth.server";
import {m11HoTermWeeksPage,m11HoTermWeeksPermissions} from "@/lib/ho-m11-terms-contract";
import {HoTermWeeksTdd} from "./HoTermWeeksTdd";
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=await headers();
 if(incoming.get("host")===HO_PRODUCTION_HOSTNAME){
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoProductionAdmissionEnv};
  const params=new URLSearchParams();for(const [key,value] of Object.entries(await searchParams)){if(typeof value==="string")params.append(key,value);else if(Array.isArray(value))for(const item of value)params.append(key,item);}
  if(!hoProductionNativeBeEnabled(env)||!m11HoTermWeeksPage(params))notFound();
  const actor=await authorizeHoProductionCentersForRender();
  if(!actor.entitled||!m11HoTermWeeksPermissions(actor.permissionKeys))forbidden();
  return <HoTermWeeksTdd key={actor.userId} productionActor={actor.userId} productionAccessReadOnly={hoProductionAccessReadsEnabled(env)}/>;
 }
 return <HoTermWeeksTdd/>;
}
