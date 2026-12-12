import { StaffTdd,StaffBackendLocked } from "./StaffTdd";
import {authorizeHoProductionCentersForRender} from "@/lib/ho-production-render-auth.server";
import {HO_PRODUCTION_HOSTNAME,hoProductionNativeBeEnabled,hoProductionAccessReadsEnabled,m11HoCoreCompatibilityFounder} from "@/lib/ho-production-admission";
import {m11HoStaffPage} from "@/lib/ho-m11-staff-contract";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { forbidden,notFound,redirect } from "next/navigation";
import type { HoEnv } from "@/lib/ho-auth";
import { authorizeHoShellForRender } from "@/lib/ho-render-auth.server";
import { normalizeHostname } from "@/lib/host-boundary";
import {staffPhaseOneRoute} from "./staff-phase-one-route";
import {staffStageReviewEnabled,staffStageReviewUrl,staffStageQuery,STAFF_REVIEW_QUERY,type StaffReviewEnv} from "./staff-stage-review-route";
import {authorizeStaffStageReview} from "./staff-stage-review-admission.server";
import {HoStaffStageReview} from "./StaffStageReview";
import {staffCombinedM1BEnabled,staffCombinedM1BUrl,staffCombinedM1BProofUrl} from "./staff-combined-m1b-route";
export const dynamic = "force-dynamic";
// PAP-2395: same approved TDD shell, native record-only Staging after Core M2 delivery.
// Local M1 fixture tooling is not imported by the runtime page.
export default async function HoStaffPage({ searchParams }: { searchParams: Promise<Record<string,string|string[]|undefined>> }) {
  const query = await searchParams;
  const incoming = new Headers(await headers());
  const { env } = await getCloudflareContext({ async: true }) as unknown as { env: HoEnv & StaffReviewEnv };
  if(incoming.get("host")===HO_PRODUCTION_HOSTNAME){
    if(!hoProductionNativeBeEnabled(env))notFound();
    const params=new URLSearchParams();for(const [k,v] of Object.entries(query)){if(typeof v==="string")params.append(k,v);else if(Array.isArray(v))for(const value of v)params.append(k,value);}
    if(!m11HoStaffPage(params))notFound();
    const actor=await authorizeHoProductionCentersForRender();
    if(!actor.entitled||!actor.userId||!actor.permissionKeys.includes("team.bo.access"))forbidden();
    const accessReads=hoProductionAccessReadsEnabled(env);
    return m11HoCoreCompatibilityFounder(env)===actor.userId?<StaffTdd nativePrincipalId={actor.userId} createAdmission="record-only" productionActor={actor.userId} productionAccessReadOnly={accessReads}/>:<StaffBackendLocked permissionKeys={actor.permissionKeys} productionAccessReadOnly={accessReads}/>;
  }
  const host=normalizeHostname(incoming.get("host")||"");
  // Server-selected, separately admitted synthetic mode. Default is unchanged.
  if(staffCombinedM1BEnabled(env,host)){
    const params=staffStageQuery(query),canonical=staffCombinedM1BUrl(params);if(!canonical)notFound();
    const proofUrl=staffCombinedM1BProofUrl(canonical);if(!proofUrl)notFound();
    const proof=await authorizeStaffStageReview({url:proofUrl,headers:incoming,env}).catch(()=>forbidden());
    if(proof.surface!=="HO")forbidden();
    if(params.has(STAFF_REVIEW_QUERY))redirect(canonical.pathname+canonical.search);
    return <HoStaffStageReview key={"combined:"+proof.actorId} proof={proof} combined/>;
  }
  if(Object.hasOwn(query,STAFF_REVIEW_QUERY)){
    if(!staffStageReviewEnabled(env,"HO",host))notFound();
    const url=staffStageReviewUrl("HO",staffStageQuery(query));if(!url)notFound();
    const proof=await authorizeStaffStageReview({url,headers:incoming,env}).catch(()=>forbidden());
    if(proof.surface!=="HO")forbidden();
    return <HoStaffStageReview key={proof.actorId} proof={proof}/>;
  }
  const phaseOne=staffPhaseOneRoute(env.APP_ENV,normalizeHostname(incoming.get("host")||""),query);
  if(phaseOne==="invalid")notFound();
  if(phaseOne==="disabled")return <StaffTdd/>;
  const actor=await authorizeHoShellForRender();
  if(!actor.entitled||!actor.userId||!actor.permissionKeys.includes("team.bo.access"))forbidden();
  return <StaffTdd nativePrincipalId={actor.userId} createAdmission="record-only"/>;
}