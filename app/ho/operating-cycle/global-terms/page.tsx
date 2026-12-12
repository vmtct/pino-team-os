import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { forbidden, notFound, redirect } from "next/navigation";
import {authorizeHoProductionCentersForRender} from "@/lib/ho-production-render-auth.server";
import {HO_PRODUCTION_HOSTNAME,hoProductionNativeBeEnabled,hoProductionAccessReadsEnabled} from "@/lib/ho-production-admission";
import {m11HoTermsPage,m11HoTermsPermissions} from "@/lib/ho-m11-terms-contract";
import { authorizeGlobalTerms } from "@/lib/ho-global-terms-facade";
import type { HoGlobalTermWeeksEnv } from "@/lib/ho-global-termweeks-read-facade";
import { BoShellGateError } from "@/lib/bo-shell-gate";
import { TeamAuthError } from "@/lib/team-auth";
import { HoGlobalTermsTdd } from "./HoGlobalTermsTdd";
export const dynamic="force-dynamic";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
  const incoming=new Headers(await headers());
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoGlobalTermWeeksEnv};
  if(incoming.get("host")===HO_PRODUCTION_HOSTNAME){
    const params=new URLSearchParams();for(const [key,value] of Object.entries(await searchParams)){if(typeof value==="string")params.append(key,value);else if(Array.isArray(value))for(const item of value)params.append(key,item);}
    if(!hoProductionNativeBeEnabled(env)||!m11HoTermsPage(params))notFound();
    const actor=await authorizeHoProductionCentersForRender();if(!actor.entitled||!m11HoTermsPermissions(actor.permissionKeys))forbidden();
    return <HoGlobalTermsTdd key={actor.userId} productionActor={actor.userId} productionAccessReadOnly={hoProductionAccessReadsEnabled(env)}/>;
  }
  try {
    await authorizeGlobalTerms(new Request("https://ho.staging.pinohouse.art/ho/operating-cycle/global-terms", { headers: incoming }), env);
  } catch (e) {
    if ((e instanceof BoShellGateError || e instanceof TeamAuthError) && e.status === 401) redirect("/staff-login?returnTo=%2Fho%2Foperating-cycle%2Fglobal-terms");
    if (e instanceof BoShellGateError && e.status === 404) notFound();
    forbidden();
  }
  return <HoGlobalTermsTdd />;
}
