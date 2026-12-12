import {handleM11HoLearning} from "@/lib/ho-m11-learning-handler";
import {targetsHoProduction} from "@/lib/ho-auth";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleHoMissionWrite, type HoMissionWriteEnv } from "@/lib/ho-mission-write-facade";
export const runtime = "nodejs";
export async function POST(request: Request): Promise<Response> {
  const { env } = await getCloudflareContext({ async: true }) as unknown as { env: HoMissionWriteEnv };
  if(targetsHoProduction(request,new URL(request.url)))return handleM11HoLearning(request,env);
  return handleHoMissionWrite(request, env);
}

export async function GET(request:Request):Promise<Response>{const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoMissionWriteEnv};return handleM11HoLearning(request,env);}
