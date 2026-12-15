/** PAP-2865: native HO list/detail GET. Host boundary admission is a separate integration. */
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleHoMissionAssignmentRead,type HoMissionAssignmentReadEnv} from "@/lib/ho-mission-assignment-read-facade";
export const runtime="nodejs",dynamic="force-dynamic";
type Context={params:Promise<{path?:string[]}>};
export async function GET(request:Request,context:Context):Promise<Response>{
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoMissionAssignmentReadEnv};
 const {path=[]}=await context.params;
 return handleHoMissionAssignmentRead(request,env,path);
}
