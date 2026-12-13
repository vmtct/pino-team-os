import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleStudentHouseStageProof,type StudentHouseAdmissionEnv} from "@/lib/pap2768-student-house-stage-admission.server";
export const dynamic="force-dynamic";
export const runtime="nodejs";
export async function GET(request:Request){
 return handleStudentHouseStageProof(request,async()=>{
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:StudentHouseAdmissionEnv};
  return env;
 });
}
