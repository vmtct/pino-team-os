import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { notFound } from "next/navigation";
import { ReceptionTv } from "@/app/pinoria-tv/reception-tv";
import { readStaffPublishedViewer, type StaffPolicyViewerEnv } from "@/lib/pinoria-tv-viewer-v1-staff";
import {PAP2768_TV_ROUTE} from "@/lib/pap2768-student-house-native-route";
import {configuredStudentHouseStage,studentHouseStageRoute,STUDENT_HOUSE_STAGE_HOST} from "@/lib/pap2768-student-house-stage-contract";
import {studentHouseStageUrl} from "@/lib/pap2768-student-house-stage-ingress";
import {authorizeStudentHouseStage,type StudentHouseAdmissionEnv} from "@/lib/pap2768-student-house-stage-admission.server";
import {StudentHouseStageReview} from "@/app/components/tos-vnext/StudentHouseStageReview";
import {configuredNativeGiftStage,nativeGiftStageSurface,type NativeGiftStageProof} from "@/lib/pap2768-student-house-native-stage";
import {authorizeNativeGiftStage} from "@/lib/pap2768-student-house-stage-admission.server";

export const dynamic = "force-dynamic";

export default async function HouseAmbientPage({ params,searchParams }: { params: Promise<{ policyRef: string }>;searchParams:Promise<Record<string,string|string[]|undefined>> }) {
  const { policyRef } = await params;
  if (!policyRef.startsWith("tvp2-house-ambient-")) notFound();
  const incoming = new Headers(await headers());
  const host = incoming.get("host");
  if (!host) notFound();
  // Exact mock reference only; all real logical TV policies keep the existing published viewer.
  if("/tv/house-ambient/"+policyRef===PAP2768_TV_ROUTE){
    if(host!==STUDENT_HOUSE_STAGE_HOST)notFound();
    const {env}=await getCloudflareContext({async:true}) as unknown as {env:StudentHouseAdmissionEnv};
    const config=configuredStudentHouseStage(env);
    const url=studentHouseStageUrl(PAP2768_TV_ROUTE,await searchParams);
    if(!config||studentHouseStageRoute(url,config)!=="TV")notFound();
    let proof:Awaited<ReturnType<typeof authorizeStudentHouseStage>>;
    try{proof=await authorizeStudentHouseStage(url,incoming,env)}catch{notFound();}
    return <StudentHouseStageReview key={proof.actorId+":"+proof.staffMemberId+":"+proof.centerId+":TV"} proof={proof}/>;
  }
  const { env } = await getCloudflareContext({ async: true }) as unknown as { env: StaffPolicyViewerEnv&StudentHouseAdmissionEnv };
  const request = new Request("https://" + host + "/tv/p/" + encodeURIComponent(policyRef), { headers: incoming });
  const result = await readStaffPublishedViewer(request, env, policyRef);
  if (result.kind === "blocked") notFound();
  let giftProof:NativeGiftStageProof|undefined;
  const giftConfig=configuredNativeGiftStage(env);
  if(giftConfig&&host===STUDENT_HOUSE_STAGE_HOST&&result.policy.selectedCenterId===giftConfig.centerId&&policyRef==="tvp2-house-ambient-"+giftConfig.centerId){
   const url=studentHouseStageUrl("/tv/house-ambient/"+policyRef,await searchParams);
   if(nativeGiftStageSurface(url,giftConfig)==="TV"){
    try{giftProof=await authorizeNativeGiftStage(url,incoming,env);}catch{giftProof=undefined;}
   }
  }
  return <ReceptionTv nativeGiftProof={giftProof} key={result.policy.policyRef} fixedCenterId={result.policy.selectedCenterId}
    staffPolicyRef={result.policy.policyRef} staffPolicy={result.policy.configuration} />;
}
