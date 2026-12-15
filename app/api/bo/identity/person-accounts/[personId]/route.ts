import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleBoPersonAccountRead,type BoPersonAccountReadEnv} from "@/lib/bo-person-account-read-handler";
import {PERSON_ACCOUNT_PATH} from "@/lib/bo-person-account-read-contract";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request,context:{params:Promise<{personId:string}>}){const {personId}=await context.params;const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoPersonAccountReadEnv};return handleBoPersonAccountRead(request,env,PERSON_ACCOUNT_PATH+"/"+personId);}
