import {handleM11HoLearning} from "@/lib/ho-m11-learning-handler";
import {targetsHoProduction} from "@/lib/ho-auth";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleHoPathRead, type HoPathReadEnv } from "@/lib/ho-path-read-facade";
export const runtime = "nodejs";
export const dynamic = "force-dynamic";
export async function GET(request: Request): Promise<Response> {
  const { env } = await getCloudflareContext({ async: true }) as unknown as { env: HoPathReadEnv };
  if(targetsHoProduction(request,new URL(request.url)))return handleM11HoLearning(request,env);
  return handleHoPathRead(request, env);
}
