import {headers} from "next/headers";
import {forbidden,notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {m11BoNativeBeEnabled} from "@/lib/bo-m11-native-be";
import {M11_DIARY_PAGE} from "@/lib/bo-m11-diary-contract";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import {authorizeBoShell} from "@/lib/bo-shell-gate";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import {BoClassroomDiariesTdd} from "./BoClassroomDiariesTdd";
/** PAP-1220/PAP-2706: native read-only Diary; exact release admission, no fixture. */
export default async function Page(){
 const incoming=new Headers(await headers()),host=incoming.get("host")??"";
 if(host==="bo.pinohouse.art"){
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv};
  if(!m11BoNativeBeEnabled(env,host))notFound();
  const selected=incoming.get(M11_BO_CENTER_HEADER);
  if(incoming.get(M11_BO_ROUTE_HEADER)!==M11_DIARY_PAGE||selected===null)notFound();
  await authorizeM11BoOperations(incoming,env,M11_DIARY_PAGE,selected==="none"?null:selected).catch(()=>forbidden());
  const actor=await authorizeBoShell(incoming,env).catch(()=>forbidden());
  if(!actor.staffMemberId||!actor.permissionKeys.includes("session.roster.view"))forbidden();
  return <BoClassroomDiariesTdd productionActor={actor.userId}/>;
 }
 if(host.toLowerCase().split(":")[0]!=="bo.staging.pinohouse.art")notFound();
 return <BoClassroomDiariesTdd/>;
}
