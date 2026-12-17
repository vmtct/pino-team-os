import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleBoPrivateLessonMapping,type BoPrivateLessonEnv} from "@/lib/bo-private-lesson-runtime";
export const runtime="nodejs";
export const dynamic="force-dynamic";
async function handle(request:Request):Promise<Response>{
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoPrivateLessonEnv};
 return handleBoPrivateLessonMapping(request,env);
}
export const GET=handle;
export const PATCH=handle;
