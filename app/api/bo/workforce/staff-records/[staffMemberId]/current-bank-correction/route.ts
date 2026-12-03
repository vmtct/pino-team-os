import { getCloudflareContext } from "@opennextjs/cloudflare";
import { handleStaffCurrentBank,type StaffCurrentBankEnv } from "@/lib/bo-staff-current-bank-handler";
export const dynamic="force-dynamic";
export async function POST(request:Request){
  const {env}=await getCloudflareContext({async:true});
  return handleStaffCurrentBank(request,env as unknown as StaffCurrentBankEnv);
}
