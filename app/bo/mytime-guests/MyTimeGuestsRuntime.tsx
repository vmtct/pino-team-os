/** PAP-2202/PAP-2487: the canonical Guest page and alias stay byte-identical.
 * This existing composition boundary owns the explicitly authenticated Staging review. */
import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {BoMyTimeGuestsTdd as BoMyTimeGuestsLive} from "./MyTimeGuestsLive";
import {GuestPiiStagingEntry} from "./GuestPiiStagingEntry";
import {READ} from "./schema";
import {m11BoNativeBeEnabled,type BoM11NativeEnv} from "@/lib/bo-m11-native-be";
import {authorizeM11BoShell} from "@/lib/team-m11-bo-shell-auth";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {nativePostId} from "../piner-posts/native-post-query";
export async function BoMyTimeGuestsTdd(){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&BoM11NativeEnv&{PAP2487_GUEST_PII_M1_FIXTURE?:string}};
 const incoming=await headers(),host=incoming.get("host")??"";
 if(m11BoNativeBeEnabled(env,host)){
  if(env.PAP2487_GUEST_PII_M1_FIXTURE==="1")notFound();
  if(incoming.get("cookie")?.split(";").some(v=>v.trim().startsWith("pino_support_session=")))forbidden();
  const center=incoming.get(M11_BO_CENTER_HEADER);
  if(incoming.get(M11_BO_ROUTE_HEADER)!=="/bo/guests"||(center!=="none"&&!nativePostId(center)))notFound();
  try{await authorizeM11BoShell(incoming,env,"/bo/guests",center==="none"?null:center);}catch{forbidden();}
  const actor=await authorizeBoShell(new Headers(incoming),env);if(!actor.staffMemberId||!actor.permissionKeys.includes(READ))forbidden();
  return <BoMyTimeGuestsLive production actorId={actor.userId}/>;
 }
 if(env.PAP2487_GUEST_PII_M1_FIXTURE!=="1")return <BoMyTimeGuestsLive/>;
 if(env.APP_ENV!=="staging"||host!=="bo.staging.pinohouse.art"||!boSkeletonEnabled(env,host))notFound();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access")||!actor.permissionKeys.includes(READ))forbidden();
 // The client admission refuses any noncanonical path/query before its scoped GET proof.
 return <GuestPiiStagingEntry actorId={actor.userId}/>;
}