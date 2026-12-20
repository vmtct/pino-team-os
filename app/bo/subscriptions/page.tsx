import {BoSubscriptionsView} from "./BoSubscriptionsView";
import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {BillsSubscriptionStageReview} from "./BillsSubscriptionStageReview";
import {reviewRequested,type ReviewQuery} from "../bills/bills-review-admission";
import {authorizeBillsReview} from "../bills/bills-review-admission.server";
import type {BoReadEnv} from "@/lib/bo-read-handler";
export default async function BoSubscriptionsPage({searchParams}:{searchParams:Promise<ReviewQuery>}) {
 const q=await searchParams;
 if(reviewRequested(q)){
  try{const incoming=await headers(),{env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv&{PAP2942_BILLS_M1_REVIEW?:string}};
   const proof=await authorizeBillsReview("/bo/subscriptions",new Headers(incoming),q,env);return <BillsSubscriptionStageReview proof={proof}/>;
  }catch{notFound()}
 }
 return <BoSubscriptionsView/>;
}
