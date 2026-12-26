import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleLessonDraft,type HoMissionWriteEnv} from "@/lib/ho-mission-write-facade";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoMissionWriteEnv};
 return handleLessonDraft(request,env);
}
