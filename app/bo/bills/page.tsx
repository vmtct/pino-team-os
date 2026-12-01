import {headers} from "next/headers";
import {notFound,forbidden} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {billPiiStageLocation,billPiiStageQuery} from "@/lib/bill-pii-stage-route";
import {BoBillsTdd} from "./BoBillsTdd";
import {BoBillPiiStagingEntry} from "./BillPiiStagingEntry";
/** PAP-1421 / PAP-2477: bounded staging-only BO Bills route. */
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=await headers(),host=(incoming.get("host")??"").toLowerCase().split(":")[0];
 if(host!=="bo.staging.pinohouse.art")notFound();
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&{APP_ENV?:string;BO_UI_ONLY?:string;PAP2487_BILLS_PII_M1_FIXTURE?:string}};
 if(env.PAP2487_BILLS_PII_M1_FIXTURE!=="1")return <BoBillsTdd/>;
 const query=billPiiStageQuery(await searchParams);
 if(env.APP_ENV!=="staging"||!boSkeletonEnabled(env,host)||query===null||!billPiiStageLocation("BO","https://"+host,"/bo/bills",query,""))notFound();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access")||!actor.permissionKeys.includes("billing.view"))forbidden();
 return <BoBillPiiStagingEntry actorId={actor.userId}/>;
}
