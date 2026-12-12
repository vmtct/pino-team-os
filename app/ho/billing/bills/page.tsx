import {headers} from "next/headers";
import {notFound,forbidden} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {authorizeHoProductionCentersForRender} from "@/lib/ho-production-render-auth.server";
import {HO_PRODUCTION_HOSTNAME,hoProductionNativeBeEnabled,hoProductionAccessReadsEnabled} from "@/lib/ho-production-admission";
import {m11HoBillsPage} from "@/lib/ho-m11-bills-contract";
import {authorizeHoShell,type HoEnv} from "@/lib/ho-auth";
import {billPiiStageLocation,billPiiStageQuery} from "@/lib/bill-pii-stage-route";
import {HoBillsTdd} from "./HoBillsTdd";
import {HoBillPiiStagingEntry} from "./HoBillPiiStagingEntry";
export default async function Page({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoEnv&{PAP2487_BILLS_PII_M1_FIXTURE?:string}};
 const h=new Headers(await headers());
 if(h.get("host")===HO_PRODUCTION_HOSTNAME){
  if(!hoProductionNativeBeEnabled(env)||env.PAP2487_BILLS_PII_M1_FIXTURE==="1")notFound();const q=new URLSearchParams();for(const [k,v] of Object.entries(await searchParams)){if(v===undefined)continue;if(typeof v!=="string")notFound();q.set(k,v);}if(!m11HoBillsPage(q))notFound();
  const actor=await authorizeHoProductionCentersForRender();if(!actor.entitled||!actor.permissionKeys.includes("billing.view"))forbidden();
  return <HoBillsTdd productionActor={actor.userId} productionAccessReadOnly={hoProductionAccessReadsEnabled(env)}/>;
 }
 if(env.PAP2487_BILLS_PII_M1_FIXTURE!=="1")return <HoBillsTdd/>;
 const incoming=await headers(),host=incoming.get("host")??"",query=billPiiStageQuery(await searchParams);
 if(env.APP_ENV!=="staging"||query===null||!billPiiStageLocation("HO","https://"+host,"/ho/billing/bills",query,""))notFound();
 const actor=await authorizeHoShell(new Headers(incoming),env);
 if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access"))forbidden();
 return <HoBillPiiStagingEntry actorId={actor.userId}/>;
}
