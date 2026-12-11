import {BoWorkshopTdd} from "@/app/components/mytime-workshop/WorkshopRuntime";
import {headers} from "next/headers";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {forbidden} from "next/navigation";
import {m11BoNativeBeEnabled,type BoM11NativeEnv} from "@/lib/bo-m11-native-be";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import type {BoShellGateEnv} from "@/lib/bo-shell-gate";
export default async function Page(){
 const h=await headers(),{env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&BoM11NativeEnv};
 if(m11BoNativeBeEnabled(env,h.get("host")??"")){
  const selected=h.get(M11_BO_CENTER_HEADER);
  if(h.get(M11_BO_ROUTE_HEADER)!=="/bo/mytime-workshops"||selected===null)forbidden();
  try{await authorizeM11BoOperations(new Headers(h),env,"/bo/mytime-workshops",selected==="none"?null:selected);}catch{forbidden();}
  return <BoWorkshopTdd productionRead/>;
 }
 return <BoWorkshopTdd/>;
}
