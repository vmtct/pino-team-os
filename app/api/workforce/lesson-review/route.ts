import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleLessonReview} from "@/lib/pap2524-lesson-review-server";
import {createLessonReviewPorts,type LessonReviewRuntimeEnv} from "@/lib/pap2524-lesson-review-ports.server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(request:Request){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:LessonReviewRuntimeEnv};
 return handleLessonReview(request,env,createLessonReviewPorts(request,env));
}
