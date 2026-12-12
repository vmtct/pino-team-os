import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {m11BoNativeBeEnabled} from "@/lib/bo-m11-native-be";
import {M11_MISSION_PAGE,m11MissionPage} from "@/lib/bo-m11-mission-contract";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import {authorizeBoShell} from "@/lib/bo-shell-gate";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import {BoMissionsTdd} from "./BoMissionsTdd";
import {MissionAssignmentStageEntry} from "./MissionAssignmentStageReview";
import {authorizeAssignmentStageReview} from "./assignment-stage-admission.server";
import {assignmentStageReviewEnabled,assignmentStageSearchParams,assignmentStageReviewUrl,hasAssignmentStageReviewPermissions,type AssignmentStageReviewEnv} from "./assignment-stage-route";

export const dynamic="force-dynamic";
/** PAP-2425: existing native workspace; isolated review only after server-owned proof. */
export default async function MissionsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=new Headers(await headers());
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv&AssignmentStageReviewEnv};
 if(m11BoNativeBeEnabled(env,incoming.get("host")??"")){
  const q=new URLSearchParams();for(const [k,v] of Object.entries(await searchParams)){if(v===undefined)continue;if(typeof v!=="string")notFound();q.set(k,v);}
  const parsed=m11MissionPage(M11_MISSION_PAGE,q),selected=incoming.get(M11_BO_CENTER_HEADER);
  if(!parsed||incoming.get(M11_BO_ROUTE_HEADER)!==M11_MISSION_PAGE||selected===null||parsed.centerId!==(selected==="none"?null:selected))notFound();
  await authorizeM11BoOperations(incoming,env,M11_MISSION_PAGE,parsed.centerId).catch(()=>forbidden());
  const actor=await authorizeBoShell(incoming,env).catch(()=>forbidden());
  if(!actor.staffMemberId||!actor.permissionKeys.includes("student.mission_assignment.view"))forbidden();
  return <BoMissionsTdd productionActor={actor.userId}/>;
 }
 if(!assignmentStageReviewEnabled(env,incoming.get("host")??""))return <BoMissionsTdd/>;
 const url=assignmentStageReviewUrl(assignmentStageSearchParams(await searchParams));
 if(!url)notFound();
 const actor=await authorizeBoShell(incoming,env).catch(()=>forbidden());
 if(!actor.entitled||!hasAssignmentStageReviewPermissions(actor.permissionKeys))forbidden();
 const admission=url.searchParams.has("centerId")?await authorizeAssignmentStageReview({url,headers:incoming,env,featureEnabled:true}).catch(()=>forbidden()):null;
 if(admission&&admission.actorId!==actor.userId)forbidden();
 return <BoMissionsTdd reviewContent={<MissionAssignmentStageEntry expectedActorId={actor.userId} admission={admission}/>}/>;
}
