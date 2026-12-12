import {handleM11OpeningEvidence} from "@/lib/bo-m11-opening-handler";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleBoOpeningEvidence,type BoOpeningEvidenceEnv} from "@/lib/bo-opening-evidence-handler";
export const dynamic="force-dynamic";
type Context={params:Promise<{path?:string[]}>};
async function handle(request:Request,context:Context){
 const {env}=await getCloudflareContext({async:true});
 const {path}=await context.params;
 if(new URL(request.url).hostname==="bo.pinohouse.art")return handleM11OpeningEvidence(request,env as unknown as BoReadEnv,path??[]);
 return handleBoOpeningEvidence(request,env as unknown as BoOpeningEvidenceEnv,path??[]);
}
export const GET=handle;
export const POST=handle;
