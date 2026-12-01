import {headers} from "next/headers";
import {notFound,forbidden} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {authorizeHoShell,type HoEnv} from "@/lib/ho-auth";
import {billPiiStageLocation,billPiiStageQuery} from "@/lib/bill-pii-stage-route";
import {HoBillsTdd} from "./HoBillsTdd";
import {HoBillPiiStagingEntry} from "@/app/bo/bills/BillPiiStagingEntry";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoEnv&{PAP2487_BILLS_PII_M1_FIXTURE?:string}};
 if(env.PAP2487_BILLS_PII_M1_FIXTURE!=="1")return <HoBillsTdd/>;
 const incoming=await headers(),host=incoming.get("host")??"",query=billPiiStageQuery(await searchParams);
 if(env.APP_ENV!=="staging"||query===null||!billPiiStageLocation("HO","https://"+host,"/ho/billing/bills",query,""))notFound();
 const actor=await authorizeHoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access"))forbidden();
 return <HoBillPiiStagingEntry actorId={actor.userId}/>;
}
