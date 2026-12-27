import {houseStream} from "@/lib/house-event-stream";
import { getCloudflareContext } from "@opennextjs/cloudflare";
import { authenticatePinoriaTvRequest, PinoriaTvAuthError, type PinoriaTvAuthEnv } from "@/lib/pinoria-tv-auth";
import type { PinoriaTvCoreBinding } from "@/lib/pinoria-tv-core";

export const runtime = "nodejs";
export const dynamic = "force-dynamic";

type Env = PinoriaTvAuthEnv & { PINO_PINORIA_TV_CORE: PinoriaTvCoreBinding };

async function readEvents(request: Request) {
  try {
    const { env } = await getCloudflareContext({ async: true }) as unknown as { env: Env };
    await authenticatePinoriaTvRequest(request, env);
    const query = new URL(request.url).searchParams;
    const centerId = query.get("centerId") ?? "";
    const after = Number(query.get("after") ?? 0);
    return Response.json(
      { data: await env.PINO_PINORIA_TV_CORE.presenceEvents(centerId, after, 100) },
      { headers: { "cache-control": "no-store" } },
    );
  } catch (error) {
    if (error instanceof PinoriaTvAuthError) return Response.json({ error: { message: error.message } }, { status: error.status });
    return Response.json({ error: { message: "Không tải được sự kiện Pinoria" } }, { status: 500 });
  }
}

export async function GET(request:Request) {
  return houseStream(request,readEvents);
}
