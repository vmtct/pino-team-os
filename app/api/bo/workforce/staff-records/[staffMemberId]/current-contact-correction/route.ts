import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleStaffCurrentContactCorrection, type StaffCurrentContactEnv } from "@/lib/bo-staff-current-contact-handler";
export const dynamic = "force-dynamic";
export async function POST(request: Request) {
  const { env } = await getCloudflareContext({ async: true });
  return handleStaffCurrentContactCorrection(request, env as unknown as StaffCurrentContactEnv);
}
