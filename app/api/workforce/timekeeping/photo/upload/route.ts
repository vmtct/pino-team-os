import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleWorkforcePhotoUpload,type WorkforcePhotoUploadEnv} from "@/lib/workforce-photo-upload-handler";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:WorkforcePhotoUploadEnv};
 return handleWorkforcePhotoUpload(request,env);
}
