import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {m11BoNativeBeEnabled,type BoM11NativeEnv} from "@/lib/bo-m11-native-be";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import {AfterschoolAccounts} from "./AfterschoolAccounts";
import {AccountPiiStagingEntry} from "./AccountPiiStagingEntry";
/** PAP-2487: disabled by default; ordinary canonical BO authorization stays in force. */
export const dynamic="force-dynamic";
export default async function AfterschoolAccountsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&BoM11NativeEnv&{PAP2487_ACCOUNTS_PII_M1_FIXTURE?:string}};
 const requestHeaders=await headers();
 if(m11BoNativeBeEnabled(env,requestHeaders.get("host")??"")){
  const selected=requestHeaders.get(M11_BO_CENTER_HEADER);
  if(requestHeaders.get(M11_BO_ROUTE_HEADER)!=="/bo/afterschool-accounts"||selected===null)notFound();
  try{await authorizeM11BoOperations(new Headers(requestHeaders),env,"/bo/afterschool-accounts",selected==="none"?null:selected);}catch{forbidden();}
  return <AfterschoolAccounts readOnly/>;
 }
 if(env.PAP2487_ACCOUNTS_PII_M1_FIXTURE!=="1")return <AfterschoolAccounts />;
 const incoming=await headers(),host=incoming.get("host")??"";
 if(env.APP_ENV!=="staging"||host!=="bo.staging.pinohouse.art"||!boSkeletonEnabled(env,host))notFound();
 if(Object.values(await searchParams).some(v=>v!==undefined))notFound();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access"))forbidden();
 return <AccountPiiStagingEntry actorId={actor.userId}/>;
}
