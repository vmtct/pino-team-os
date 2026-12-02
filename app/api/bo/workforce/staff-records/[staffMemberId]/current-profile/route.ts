import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleStaffCurrentProfileRead, type StaffCurrentProfileEnv } from "@/lib/bo-staff-current-profile-handler";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const { env } = await getCloudflareContext({ async: true });
  return handleStaffCurrentProfileRead(request, env as unknown as StaffCurrentProfileEnv);
}
