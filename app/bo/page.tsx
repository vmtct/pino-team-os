import {unscheduledBoTarget,unscheduledReviewUrl,type UnscheduledReviewEnv} from "@/lib/pap2906-unscheduled-stage";
import {authorizeBoEvidenceRuntime,type BoEvidenceRuntimeEnv} from "@/lib/pap1432-bo-evidence-admission.server";
import {CAMERA_STAGE_HOST} from "@/lib/pap1612-camera-stage-route";
import {subscriptionReviewQuery} from "./bills/bills-review-admission";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import { notFound, redirect } from "next/navigation";
import { BO_SIDEBAR_MODULES } from "@/lib/bo-sidebar-routes";
import { retiredSalaryPeriodRedirectUrl } from "@/lib/bo-url-contract";
import {headers} from "next/headers";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
import {runningClassSearchParams} from "./running-classes/running-class-review-query";
import {parseRunningClassStageQuery} from "./running-classes/running-class-stage-admission";
import { BoRuntimeEntry } from "./components/registration/BoRuntimeBoundary";
import { canonicalParentRoute } from "./parents/parent-route";
import { canonicalStaffDirectoryRoute } from "./workforce/staffs/staff-directory-route";
import {assignmentStageReviewEnabled,assignmentStageReviewRequested,assignmentStageSearchParams,assignmentStageReviewUrl,type AssignmentStageReviewEnv} from "./missions/assignment-stage-route";

export default async function BoPage({ searchParams }: { searchParams: Promise<Record<string, string | string[] | undefined>> }) {
  const query = await searchParams;
  if(query.module==="timekeeping"&&query.unscheduledReview==="pap2906"){
    const incoming=new Headers(await headers());
    if(incoming.get("host")!==CAMERA_STAGE_HOST.BO)notFound();
    const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoEvidenceRuntimeEnv&UnscheduledReviewEnv};
    const target=unscheduledBoTarget(query,env);
    if(!target)notFound();
    const runtime=unscheduledReviewUrl(new URL(target,"https://"+CAMERA_STAGE_HOST.BO));
    if(!runtime)notFound();
    const proof=await authorizeBoEvidenceRuntime(runtime,incoming,env).catch(()=>null);
    if(!proof||proof.centerId!==query.centerId)notFound();
    redirect(target);
  }
  const review = subscriptionReviewQuery(query);
  if (review) {
    const {authorizeBillsReview} = await import("./bills/bills-review-admission.server");
    const proof = await (async () => {
      const incoming = await headers();
      const {env} = await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv & {PAP2942_BILLS_M1_REVIEW?:string}};
      return authorizeBillsReview("/bo/subscriptions", new Headers(incoming), review, env);
    })().catch(() => notFound());
    const {BillsSubscriptionStageReview} = await import("./subscriptions/BillsSubscriptionStageReview");
    return <BillsSubscriptionStageReview proof={proof}/>;
  }
  if(query.module==="classes"){
    const incoming=await headers();const {env}=await getCloudflareContext({async:true}) as unknown as {env:{APP_ENV?:string;BO_UI_ONLY?:string}};
    if(boSkeletonEnabled(env,incoming.get("host")??"")){const target=parseRunningClassStageQuery(runningClassSearchParams(query),true);if(!target)notFound();redirect(target);}
  }
  // PAP-2389: exact legacy Parent route, staging only, preserve canonical IDs.
  if(query.module==="parents"){
    const incoming=await headers();const {env}=await getCloudflareContext({async:true}) as unknown as {env:{APP_ENV?:string;BO_UI_ONLY?:string}};
    if(boSkeletonEnabled(env,incoming.get("host")??"")){const target=canonicalParentRoute(query,true);if(!target)notFound();redirect(target);}
  }
  // PAP-2772: explicit review opt-in; ordinary live alias remains native.
  if(query.module==="missions"&&assignmentStageReviewRequested(assignmentStageSearchParams(query))){
    const incoming=await headers();
    const {env}=await getCloudflareContext({async:true}) as unknown as {env:AssignmentStageReviewEnv};
    if(!assignmentStageReviewEnabled(env,incoming.get("host")??""))notFound();
    const target=assignmentStageReviewUrl(assignmentStageSearchParams(query),true);
    if(!target)notFound();
    redirect(target.pathname+target.search);
  }
  // PAP-2411: exact Staff Directory compatibility alias, Staging only.
  if(query.module==="staffs"){
    const incoming=await headers();const {env}=await getCloudflareContext({async:true}) as unknown as {env:{APP_ENV?:string;BO_UI_ONLY?:string}};
    if(boSkeletonEnabled(env,incoming.get("host")??"")){const target=canonicalStaffDirectoryRoute(query,true);if(!target)notFound();redirect(target);}
  }
  const options = Object.fromEntries(["centerId", "from", "to"].flatMap(key => typeof query[key] === "string" ? [[key, query[key]]] : []));
  if (query.module === "salaryPeriods") redirect(retiredSalaryPeriodRedirectUrl(query));
  // PAP-1547 / PAP-1316: invalid, retired or ambiguous BO query modules
  // must not silently land on Students or discard the requested Center.
  if (query.module !== undefined && (typeof query.module !== "string" || !BO_SIDEBAR_MODULES.includes(query.module))) notFound();
  return <BoRuntimeEntry moduleKey={typeof query.module === "string" ? query.module : "students"} options={options} />;
}
