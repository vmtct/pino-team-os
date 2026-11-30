import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleTosChecklistStageProof,authorizeTosChecklistStage} from "@/lib/pap2451-tos-checklist-admission.server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(request:Request){
 return handleTosChecklistStageProof(request,async()=>{
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:Parameters<typeof authorizeTosChecklistStage>[2]};
  return env;
 });
}
