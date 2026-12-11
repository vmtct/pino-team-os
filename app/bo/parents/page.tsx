import { headers } from "next/headers";
import { forbidden,notFound } from "next/navigation";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { boSkeletonEnabled } from "@/lib/bo-skeleton";
import { authorizeBoShell,type BoShellGateEnv } from "@/lib/bo-shell-gate";
import { ParentStagingEntry } from "./ParentStagingEntry";
import { canonicalParentRoute } from "./parent-route";
import {m11BoNativeBeEnabled,type BoM11NativeEnv} from "@/lib/bo-m11-native-be";
import {m11GuestParentPageQuery,M11_PARENT_PAGE} from "@/lib/bo-m11-guest-parent-contract";
import {authorizeM11BoShell} from "@/lib/team-m11-bo-shell-auth";
/** PAP-2389 / SCH-PARENTS-GUARDIANS — exact staging M1-B, existing authenticated BO shell. */
export const dynamic="force-dynamic";
export default async function ParentsPage({searchParams}: {searchParams: Promise<Record<string,string|string[]|undefined>>}) {
  const incoming=await headers(),host=incoming.get("host")??"";
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv & BoM11NativeEnv};
  const production=m11BoNativeBeEnabled(env,host);
  if(!production&&(host!=="bo.staging.pinohouse.art"||env.APP_ENV!=="staging"||!boSkeletonEnabled(env,host)))notFound();
  const query=await searchParams;
  if(!canonicalParentRoute(query))notFound();
  if(production){
    const params=new URLSearchParams();for(const [k,v] of Object.entries(query)){if(v===undefined)continue;if(typeof v!=="string")notFound();params.set(k,v);}
    const scoped=m11GuestParentPageQuery(M11_PARENT_PAGE,params);if(!scoped)notFound();
    if(incoming.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))forbidden();
    try{await authorizeM11BoShell(incoming,env,M11_PARENT_PAGE,scoped.centerId);}catch{forbidden();}
  }
  const actor=await authorizeBoShell(new Headers(incoming),env);
  if(!actor.permissionKeys.includes("identity.parent_directory.view"))forbidden();
  return <ParentStagingEntry actorId={actor.userId} production={production} actorEmail={actor.email} canCreate={actor.permissionKeys.includes("identity.parent.create")} canEdit={actor.permissionKeys.includes("identity.parent.edit")}/>;
}
