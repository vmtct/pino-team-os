import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleBoTimekeepingPhoto} from "@/lib/bo-timekeeping-photo-handler";
export const dynamic="force-dynamic";
export async function GET(request:Request){
 const {env}=await getCloudflareContext({async:true});
 return handleBoTimekeepingPhoto(request,env as unknown as Parameters<typeof handleBoTimekeepingPhoto>[1]);
}
