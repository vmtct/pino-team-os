import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleStaffRegistrationEvidenceRead, type StaffRegistrationEvidenceEnv } from "@/lib/bo-staff-registration-evidence-handler";
export const dynamic = "force-dynamic";
export async function GET(request: Request) {
  const { env } = await getCloudflareContext({ async: true });
  return handleStaffRegistrationEvidenceRead(request, env as unknown as StaffRegistrationEvidenceEnv);
}
