import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleLessonPublication,type HoMissionWriteEnv} from "@/lib/ho-mission-write-facade";
export const runtime="nodejs";
export const dynamic="force-dynamic";
async function handle(request:Request,context:{params:Promise<{missionId:string}>}){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoMissionWriteEnv};
 return handleLessonPublication(request,env,(await context.params).missionId,"pathway");
}
export {handle as GET,handle as POST};
