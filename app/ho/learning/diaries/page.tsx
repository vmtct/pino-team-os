import {headers} from "next/headers";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {forbidden,notFound} from "next/navigation";
import {HO_PRODUCTION_HOSTNAME,hoProductionNativeBeEnabled,hoProductionAccessReadsEnabled,type HoProductionAdmissionEnv} from "@/lib/ho-production-admission";
import {authorizeHoProductionCentersForRender} from "@/lib/ho-production-render-auth.server";
import {m11HoDiaryPage,m11HoDiaryPermissions} from "@/lib/ho-m11-diary-contract";
import {HoDiariesTdd} from "./HoDiariesTdd";
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=await headers();
 if(incoming.get("host")===HO_PRODUCTION_HOSTNAME){
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoProductionAdmissionEnv};
  const params=new URLSearchParams();for(const [key,value] of Object.entries(await searchParams)){if(typeof value==="string")params.append(key,value);else if(Array.isArray(value))for(const item of value)params.append(key,item);}
  if(!hoProductionNativeBeEnabled(env)||!m11HoDiaryPage(params))notFound();
  const actor=await authorizeHoProductionCentersForRender();
  if(!actor.entitled||!m11HoDiaryPermissions(actor.permissionKeys))forbidden();
  return <HoDiariesTdd key={actor.userId} productionActor={actor.userId} productionAccessReadOnly={hoProductionAccessReadsEnabled(env)}/>;
 }
 return <HoDiariesTdd/>;
}
