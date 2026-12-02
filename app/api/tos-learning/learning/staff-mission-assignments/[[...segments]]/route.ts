import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleTosStaffTrainingCandidate} from "@/lib/tos-staff-training-host-candidate";
export const runtime="nodejs";
export const dynamic="force-dynamic";
async function handle(r:Request){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:Parameters<typeof handleTosStaffTrainingCandidate>[1]};
 return handleTosStaffTrainingCandidate(r,env);
}
export const GET=handle;
export const POST=handle;
export const PUT=handle;
export const PATCH=handle;
export const DELETE=handle;
export const HEAD=handle;
export const OPTIONS=handle;
