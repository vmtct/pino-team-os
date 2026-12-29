import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleBoNews, type BoNewsEnv } from "@/lib/bo-news-handler";

export const dynamic = "force-dynamic";

type Context = { params: Promise<{ path?: string[] }> };

async function handle(request: Request, context: Context) {
  const { env } = await getCloudflareContext({ async: true });
  const { path } = await context.params;
  return handleBoNews(request, env as unknown as BoNewsEnv, path ?? []);
}

export const GET = handle;
export const POST = handle;
export const PUT = handle;
