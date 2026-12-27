import {houseStream} from "@/lib/house-event-stream";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { runtimeJson, tvRuntimeCookie, type TvRuntimeCoreBinding } from "@/lib/tv-runtime-core";
export const runtime="nodejs";export const dynamic="force-dynamic";
type Env={PINO_TV_RUNTIME_CORE:TvRuntimeCoreBinding};type Context={params:Promise<{displayId:string}>};
async function readEvents(request:Request,context:Context){
  const token=tvRuntimeCookie(request);if(!token)return Response.json({error:{code:"TV_RUNTIME_SESSION_REQUIRED",message:"TV runtime session is required"}},{status:401});
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:Env};const {displayId}=await context.params;
  const query=new URL(request.url).searchParams;const after=Number(query.get("after")??0);
  if(!Number.isSafeInteger(after)||after<0)return Response.json({error:{code:"PLATFORM_INVALID_INPUT",message:"after is invalid"}},{status:400});
  return runtimeJson(await env.PINO_TV_RUNTIME_CORE.events(token,displayId,after,100));
}

export async function GET(request:Request,context:Context) {
  return houseStream(request,r=>readEvents(r,context));
}
