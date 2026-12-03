import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleWorkforcePhotoReceipt,type WorkforcePhotoReceiptEnv} from "@/lib/workforce-photo-receipt-handler";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request){
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:WorkforcePhotoReceiptEnv};
 return handleWorkforcePhotoReceipt(request,env,"missing");
}
