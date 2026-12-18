/** Isolated generated fixture assets only; no Notion/R2 URL or public file. */
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {createLessonReviewPorts,type LessonReviewRuntimeEnv} from "@/lib/pap2524-lesson-review-ports.server";
import {readAdmittedLessonReview} from "@/lib/pap2524-lesson-review-server";
import {lessonReviewMedia} from "@/lib/pap2524-lesson-review-media";
export const dynamic="force-dynamic";
export const runtime="nodejs";
const host="tos.staging.pinohouse.art";
export async function GET(request:Request,{params}:{params:Promise<{asset:string}>}){
 const {asset}=await params,url=new URL(request.url);
 const headers={"cache-control":"private, no-store","x-content-type-options":"nosniff"};
 const deny=(status:number)=>new Response(null,{status,headers});
 if(request.headers.get("host")!==host||url.origin!=="https://"+host||url.search||url.pathname!=="/qa/pap2524/"+asset||!Object.hasOwn(lessonReviewMedia,asset))return deny(404);
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:LessonReviewRuntimeEnv};
 if(env.APP_ENV!=="staging"||env.LESSON_M1_REVIEW!=="native-readonly"||!env.LESSON_M1_REVIEW_CENTER_ID||!env.LESSON_M1_REVIEW_CLASS_ID||!env.LESSON_M1_REVIEW_DATE)return deny(404);
 try{await readAdmittedLessonReview({mode:"admission",centerId:env.LESSON_M1_REVIEW_CENTER_ID,runningClassId:env.LESSON_M1_REVIEW_CLASS_ID,localDate:env.LESSON_M1_REVIEW_DATE},env,createLessonReviewPorts(request,env))}catch{return deny(403)}
 const media=lessonReviewMedia[asset as keyof typeof lessonReviewMedia],bytes=Buffer.from(media.base64,"base64");
 const base={...headers,"content-type":media.contentType,"accept-ranges":"bytes"};
 const range=request.headers.get("range");
 if(!range)return new Response(new Uint8Array(bytes),{headers:{...base,"content-length":String(bytes.length)}});
 const match=/^bytes=(\d+)-(\d*)$/.exec(range);
 if(!match)return new Response(null,{status:416,headers:{...base,"content-range":"bytes */"+bytes.length}});
 const start=Number(match[1]),end=match[2]?Math.min(Number(match[2]),bytes.length-1):bytes.length-1;
 if(!Number.isSafeInteger(start)||!Number.isSafeInteger(end)||start<0||end<start||start>=bytes.length)return new Response(null,{status:416,headers:{...base,"content-range":"bytes */"+bytes.length}});
 return new Response(new Uint8Array(bytes.subarray(start,end+1)),{status:206,headers:{...base,"content-range":"bytes "+start+"-"+end+"/"+bytes.length,"content-length":String(end-start+1)}});
}
