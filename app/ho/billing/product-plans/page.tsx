import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {HoWorkspace} from "@/app/ho/HoWorkspace";
import {authorizeHoShell,type HoEnv} from "@/lib/ho-auth";
import {authorizeHoProductionCentersForRender} from "@/lib/ho-production-render-auth.server";
import {hoProductionNativeBeEnabled,hoProductionAccessReadsEnabled,HO_PRODUCTION_HOSTNAME,m11HoCoreCompatibilityFounder} from "@/lib/ho-production-admission";
import {parseNativePlanQuery} from "./product-plan-navigation";
import {normalizeHostname} from "@/lib/host-boundary";
import {ProductPlanNativeEntry,ProductPlanBackendLocked} from "./ProductPlanNativeContent";
import {PLAN_READ,PLAN_EDIT} from "./schema";
import {productPlanStageQuery,productPlanActorAllowed} from "./product-plan-stage-admission";
export const dynamic="force-dynamic";
// PAP-2365 / PAP-2715: exact private native route, default-off Production compatibility; no fixture fallback.
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=new Headers(await headers());
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoEnv};
 const production=incoming.get("host")===HO_PRODUCTION_HOSTNAME&&hoProductionNativeBeEnabled(env);
 const raw=await searchParams;
 const params=new URLSearchParams();
 for(const [key,value] of Object.entries(raw)){if(typeof value==="string")params.append(key,value);else if(Array.isArray(value))for(const item of value)params.append(key,item);}
 const query=production?parseNativePlanQuery(params):productPlanStageQuery(env.APP_ENV,normalizeHostname(incoming.get("host")||""),raw);
 if(!query)notFound();
 const actor=production?await authorizeHoProductionCentersForRender():await authorizeHoShell(incoming,env);
 if(!productPlanActorAllowed(actor))forbidden();
 const backendLocked=production&&m11HoCoreCompatibilityFounder(env)!==actor.userId;
 return <HoWorkspace module="productPlans" productionReadOnly={production} productionAccessReadOnly={production&&hoProductionAccessReadsEnabled(env)} content={backendLocked?<ProductPlanBackendLocked permissionKeys={actor.permissionKeys.filter(k=>k===PLAN_READ)}/>:<ProductPlanNativeEntry key={actor.userId} actorId={actor.userId} permissionKeys={actor.permissionKeys.filter(k=>k===PLAN_READ||k===PLAN_EDIT)} initialRecord={query.record??undefined} initialTab={query.tab}/>}/>;
}
