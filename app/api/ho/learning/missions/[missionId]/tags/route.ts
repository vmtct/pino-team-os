import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleHoMissionTags} from "@/lib/ho-mission-tags-facade";
import type {HoMissionWriteEnv} from "@/lib/ho-mission-write-facade";

export const runtime = "nodejs";

async function dispatch(request: Request, context: {params: Promise<{missionId: string}>}) {
  const {env} = await getCloudflareContext({async: true}) as unknown as {env: HoMissionWriteEnv};
  const {missionId} = await context.params;
  return handleHoMissionTags(request, env, missionId);
}

export {dispatch as GET, dispatch as PUT};
