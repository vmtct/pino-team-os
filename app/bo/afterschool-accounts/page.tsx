import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {authorizeBoShell,type BoShellGateEnv} from "@/lib/bo-shell-gate";
import {CANONICAL_PERSON_ID} from "@/lib/bo-person-account-read-contract";
import {AfterschoolAccounts} from "./AfterschoolAccounts";
import {PersonAccountM1BEntry} from "./PersonAccountM1BEntry";
/** PAP-2816: opt-in exact Staging QA read review. Ordinary pilot route and
 * retired legacy fixture flags remain unchanged when disabled. */
export const dynamic="force-dynamic";
export default async function AfterschoolAccountsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&{APP_ENV?:string;PAP2816_PERSON_ACCOUNT_M1B?:string;PAP2816_QA_FIXTURE_PERSON_ID?:string}};
 if(env.PAP2816_PERSON_ACCOUNT_M1B!=="1"||env.APP_ENV!=="staging")return <AfterschoolAccounts />;
 const incoming=await headers();
 if(incoming.get("host")!=="bo.staging.pinohouse.art")return <AfterschoolAccounts />;
 if(Object.values(await searchParams).some(v=>v!==undefined))notFound();
 const actor=await authorizeBoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access"))forbidden();
 // Configured only after exact synthetic Parent→Person relationship verification.
 const fixture=env.PAP2816_QA_FIXTURE_PERSON_ID;
 return <PersonAccountM1BEntry actorId={actor.userId} fixturePersonId={fixture&&CANONICAL_PERSON_ID.test(fixture)?fixture:null}/>;
}
