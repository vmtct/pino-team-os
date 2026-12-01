import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {BoMyTimeGuestsTdd} from "../mytime-guests/MyTimeGuestsRuntime";
import {GuestPiiStagingEntry} from "../mytime-guests/GuestPiiStagingEntry";
import {READ} from "../mytime-guests/schema";
/** PAP-2487: disabled by default, same authenticated canonical BO route. */
export const dynamic="force-dynamic";
export default async function GuestsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&{APP_ENV?:string;BO_UI_ONLY?:string;PAP2487_GUEST_PII_M1_FIXTURE?:string}};
 if(env.PAP2487_GUEST_PII_M1_FIXTURE!=="1")return <BoMyTimeGuestsTdd/>;
 const incoming=await headers(),host=incoming.get("host")??"";
 if(env.APP_ENV!=="staging"||host!=="bo.staging.pinohouse.art"||!boSkeletonEnabled(env,host))notFound();
 const query=await searchParams;if(Object.values(query).some(v=>v!==undefined))notFound();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access")||!actor.permissionKeys.includes(READ))forbidden();
 return <GuestPiiStagingEntry actorId={actor.userId}/>;
}
