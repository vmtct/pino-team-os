import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleHoTvAds,type HoTvAdsEnv} from "@/lib/ho-tv-ads-facade";
export const runtime="nodejs";
export const dynamic="force-dynamic";
async function handle(request:Request):Promise<Response>{
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoTvAdsEnv};
  return handleHoTvAds(request,env);
}
export const GET=handle;
export const POST=handle;
