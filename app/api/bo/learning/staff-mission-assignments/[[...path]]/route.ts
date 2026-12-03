import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleStaffMissionCandidate} from "@/lib/staff-mission-bff-candidate";
import {assignmentRuntimeEnabled,type AssignmentStageReviewEnv} from "@/app/bo/missions/assignment-stage-route";
export const runtime="nodejs";
export const dynamic="force-dynamic";
async function handle(request:Request){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:Parameters<typeof handleStaffMissionCandidate>[1]&AssignmentStageReviewEnv};
 const url=new URL(request.url);
 if(!assignmentRuntimeEnabled(env,url.host))return Response.json({error:{code:"PLATFORM_NOT_FOUND"}},{status:404,headers:{"cache-control":"no-store"}});
 return handleStaffMissionCandidate(request,env,"BO",url.pathname.slice("/api/bo/".length));
}
export const GET=handle;
export const POST=handle;
export const PUT=handle;
export const PATCH=handle;
export const DELETE=handle;
export const HEAD=handle;
export const OPTIONS=handle;
