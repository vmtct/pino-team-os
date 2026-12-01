import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {AfterschoolAccounts} from "./AfterschoolAccounts";
import {AccountPiiStagingEntry} from "./AccountPiiStagingEntry";
/** PAP-2487: disabled by default; ordinary canonical BO authorization stays in force. */
export const dynamic="force-dynamic";
export default async function AfterschoolAccountsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&{APP_ENV?:string;BO_UI_ONLY?:string;PAP2487_ACCOUNTS_PII_M1_FIXTURE?:string}};
 if(env.PAP2487_ACCOUNTS_PII_M1_FIXTURE!=="1")return <AfterschoolAccounts />;
 const incoming=await headers(),host=incoming.get("host")??"";
 if(env.APP_ENV!=="staging"||host!=="bo.staging.pinohouse.art"||!boSkeletonEnabled(env,host))notFound();
 if(Object.values(await searchParams).some(v=>v!==undefined))notFound();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access"))forbidden();
 return <AccountPiiStagingEntry actorId={actor.userId}/>;
}
