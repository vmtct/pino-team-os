/** PAP-2489 exact HO Checklist API; the facade requires independent shell
 * authorization, provider proof and runtime admission on every request. */
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleChecklistConfiguration,type ChecklistFacadeEnv} from "@/lib/checklist-configuration-facade";
export const dynamic="force-dynamic";
async function handle(request:Request){
 const {env}=await getCloudflareContext({async:true});
 return handleChecklistConfiguration(request,env as unknown as ChecklistFacadeEnv);
}
export const GET=handle;
export const POST=handle;
export const PATCH=handle;
