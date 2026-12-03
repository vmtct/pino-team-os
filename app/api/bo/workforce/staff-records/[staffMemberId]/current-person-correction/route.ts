import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleStaffCurrentPersonCorrection, type StaffCurrentPersonEnv } from "@/lib/bo-staff-current-person-handler";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const { env } = await getCloudflareContext({ async: true });
  return handleStaffCurrentPersonCorrection(request, env as unknown as StaffCurrentPersonEnv);
}
