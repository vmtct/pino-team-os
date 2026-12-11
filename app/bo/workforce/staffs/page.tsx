import { headers } from "next/headers";
import { forbidden,notFound } from "next/navigation";
import {authorizeBoShell} from "@/lib/bo-shell-gate";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import {staffStageReviewEnabled,staffStageReviewUrl,staffStageQuery,STAFF_REVIEW_QUERY,type StaffReviewEnv} from "@/app/ho/staff/staff-stage-review-route";
import {authorizeStaffStageReview} from "@/app/ho/staff/staff-stage-review-admission.server";
import {BoStaffDirectoryStageEntry} from "./StaffDirectoryStageReview";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { boSkeletonEnabled } from "@/lib/bo-skeleton";
import { BO_STAGING_HOSTNAME, normalizeHostname } from "@/lib/host-boundary";
import { BoRuntimeEntry } from "../../components/registration/BoRuntimeBoundary";
import { canonicalStaffDirectoryRoute } from "./staff-directory-route";
import {StaffDirectoryLiveEntry} from "./StaffDirectoryLiveEntry";
import {m11BoNativeBeEnabled} from "@/lib/bo-m11-native-be";
import {m11StaffPage} from "@/lib/bo-m11-staff-contract";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
/** PAP-2411 — reuse existing authorized BO shell and exact Staff module. */
export const dynamic = "force-dynamic";
export default async function StaffDirectoryPage({searchParams}: {searchParams: Promise<Record<string,string|string[]|undefined>>}) {
  const incoming = await headers();
  const host = normalizeHostname(incoming.get("host") ?? "");
  const {env} = await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv & StaffReviewEnv};
  const query = await searchParams;
  if(m11BoNativeBeEnabled(env,host)){
    const params=new URLSearchParams();for(const [k,v] of Object.entries(query)){if(v===undefined)continue;if(typeof v!=="string")notFound();params.set(k,v);}
    const parsed=m11StaffPage("/bo/workforce/staffs",params),selected=incoming.get(M11_BO_CENTER_HEADER);
    if(!parsed||incoming.get(M11_BO_ROUTE_HEADER)!=="/bo/workforce/staffs"||selected===null||parsed.centerId!==(selected==="none"?null:selected))notFound();
    await authorizeM11BoOperations(new Headers(incoming),env,parsed.path,parsed.centerId).catch(()=>forbidden());
    const actor=await authorizeBoShell(new Headers(incoming),env).catch(()=>forbidden());
    if(!actor.permissionKeys.includes("staff.record.view"))forbidden();
    const options=Object.fromEntries(["centerId","view"].flatMap(key=>typeof query[key]==="string"?[[key,query[key]]]:[]));
    return <StaffDirectoryLiveEntry currentUser={{displayName:actor.displayName}} actorId={actor.userId} options={options} productionRead/>;
  }
  if (host !== BO_STAGING_HOSTNAME || env.APP_ENV !== "staging" || !boSkeletonEnabled(env,host)) notFound();
  if(Object.hasOwn(query,STAFF_REVIEW_QUERY)){
    if(!staffStageReviewEnabled(env,"BO",host))notFound();
    const url=staffStageReviewUrl("BO",staffStageQuery(query));if(!url)notFound();
    const requestHeaders=new Headers(incoming),actor=await authorizeBoShell(requestHeaders,env).catch(()=>forbidden());
    if(!actor.entitled||!actor.permissionKeys.includes("team.bo.access"))forbidden();
    const proof=url.searchParams.has("centerId")?await authorizeStaffStageReview({url,headers:requestHeaders,env}).catch(()=>forbidden()):null;
    if(proof&&(proof.surface!=="BO"||proof.actorId!==actor.userId))forbidden();
    return <BoStaffDirectoryStageEntry expectedActorId={actor.userId} proof={proof}/>;
  }
  if (!canonicalStaffDirectoryRoute(query)) notFound();
  const options = Object.fromEntries(["centerId","view"].flatMap(key => typeof query[key] === "string" ? [[key,query[key]]] : []));
  const actor = await authorizeBoShell(new Headers(incoming), env).catch(() => forbidden());
  if (!actor.entitled || !actor.permissionKeys.includes("team.bo.access")) forbidden();
  return <BoRuntimeEntry moduleKey="staffs" options={options} staffActorId={actor.userId} />;
}
