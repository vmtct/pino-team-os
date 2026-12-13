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
export async function BoMyTimeGuestsTdd(){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&{APP_ENV?:string;BO_UI_ONLY?:string;PAP2487_GUEST_PII_M1_FIXTURE?:string}};
 if(env.PAP2487_GUEST_PII_M1_FIXTURE!=="1")return <BoMyTimeGuestsLive/>;
 const incoming=await headers(),host=incoming.get("host")??"";
 if(env.APP_ENV!=="staging"||host!=="bo.staging.pinohouse.art"||!boSkeletonEnabled(env,host))notFound();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access")||!actor.permissionKeys.includes(READ))forbidden();
 // The client admission refuses any noncanonical path/query before its scoped GET proof.
 return <GuestPiiStagingEntry actorId={actor.userId}/>;
}