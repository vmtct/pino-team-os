import {BoEnrollmentTdd} from "./EnrollmentRuntime";
import {headers} from "next/headers";
import {notFound,forbidden} from "next/navigation";
import {m11BoNativeBeEnabled,type BoM11NativeEnv} from "@/lib/bo-m11-native-be";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import type {BoShellGateEnv} from "@/lib/bo-shell-gate";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {boSkeletonEnabled} from "@/lib/bo-skeleton";
export default async function EnrollmentPage(){
 const h=await headers(),host=h.get("host")??"";
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&BoM11NativeEnv};
 if(m11BoNativeBeEnabled(env,host)){
  const selected=h.get(M11_BO_CENTER_HEADER);
  if(h.get(M11_BO_ROUTE_HEADER)!=="/bo/enrollments"||selected===null)notFound();
  await authorizeM11BoOperations(new Headers(h),env,"/bo/enrollments",selected==="none"?null:selected).catch(()=>forbidden());
  return <BoEnrollmentTdd productionRead/>;
 }
 if(host.split(":")[0]!=="bo.staging.pinohouse.art"||!boSkeletonEnabled(env,host))notFound();
 return <BoEnrollmentTdd/>;
}
