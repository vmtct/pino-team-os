import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {BoBillsTdd} from "./BoBillsTdd";
import {BillsStageReview} from "./BillsStageReview";
import {reviewRequested,type ReviewQuery} from "./bills-review-admission";
import {authorizeBillsReview} from "./bills-review-admission.server";
import type {BoReadEnv} from "@/lib/bo-read-handler";
/** Ordinary native Bills remain authorized by the BO shell; exact scoped QA opt-in is separate. */
export default async function Page({searchParams}:{searchParams:Promise<ReviewQuery>}){
 const incoming=await headers(),host=(incoming.get("host")??"").toLowerCase().split(":")[0];
 if(host!=="bo.staging.pinohouse.art")notFound();
 const q=await searchParams;
 if(reviewRequested(q)){
  try{const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv&{PAP2942_BILLS_M1_REVIEW?:string}};
   const proof=await authorizeBillsReview("/bo/bills",new Headers(incoming),q,env);return <BillsStageReview path="/bo/bills" proof={proof}/>;
  }catch{notFound()}
 }
 return <BoBillsTdd/>;
}
