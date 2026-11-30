import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleBoTimekeepingEvidenceList} from "@/lib/bo-timekeeping-evidence-list-handler";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const {env}=await getCloudflareContext({async:true});
 return handleBoTimekeepingEvidenceList(request,env as unknown as Parameters<typeof handleBoTimekeepingEvidenceList>[1]);
}
