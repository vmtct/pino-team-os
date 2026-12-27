import {getCloudflareContext} from "@opennextjs/cloudflare";
import {importHistory} from "@/lib/bo-history";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function POST(request:Request):Promise<Response>{
  const {env}=await getCloudflareContext({async:true});
  return importHistory(request,env as unknown as Parameters<typeof importHistory>[1]);
}
