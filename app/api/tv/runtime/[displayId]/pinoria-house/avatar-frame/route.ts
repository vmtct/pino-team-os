import {getCloudflareContext} from "@opennextjs/cloudflare";
import {runtimeJson,tvRuntimeCookie,type TvRuntimeCoreBinding} from "@/lib/tv-runtime-core";
export const runtime="nodejs";
export const dynamic="force-dynamic";
export async function GET(request:Request,context:{params:Promise<{displayId:string}>}){
  const token=tvRuntimeCookie(request);
  const fail=(status:number)=>new Response(null,{status,headers:{"cache-control":"no-store"}});
  if(!token)return fail(401);
  const url=new URL(request.url);
  if(url.hostname!=="tos.staging.pinohouse.art")return fail(404);
  const params=url.searchParams;
  const sessionId=request.headers.get("x-tv-session");
  if(!sessionId||new Set(params.keys()).size!==params.size)return fail(400);
  const {displayId}=await context.params;
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:{PINO_TV_RUNTIME_CORE:TvRuntimeCoreBinding}};
  try{
    const result=await env.PINO_TV_RUNTIME_CORE.avatarFrame(token,displayId,sessionId,Object.fromEntries(params),params.has("slot"));
    return runtimeJson(result);
  }catch{return fail(503)}
}
