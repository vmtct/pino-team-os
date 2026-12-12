import {headers} from "next/headers";
import {notFound,forbidden} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {BoOpenStudioPassesTdd} from "./BoOpenStudioPassesTdd";
import {m11BoNativeBeEnabled} from "@/lib/bo-m11-native-be";
import {M11_PASS_PAGE,M11_PASS_PERMISSION} from "@/lib/bo-m11-pass-contract";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "@/lib/team-m11-shell-admission";
import {authorizeM11BoOperations} from "@/lib/bo-m11-workforce-auth";
import {authorizeBoShell} from "@/lib/bo-shell-gate";
import type {BoReadEnv} from "@/lib/bo-read-handler";
/** PAP-1224/PAP-2706: actual native TDD only under exact release admission. */
export default async function Page(){
 const incoming=new Headers(await headers()),host=incoming.get("host")??"";
 if(host==="bo.pinohouse.art"){
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv};
  if(!m11BoNativeBeEnabled(env,host))notFound();
  const selected=incoming.get(M11_BO_CENTER_HEADER);if(incoming.get(M11_BO_ROUTE_HEADER)!==M11_PASS_PAGE||selected===null)notFound();
  await authorizeM11BoOperations(incoming,env,M11_PASS_PAGE,selected==="none"?null:selected).catch(()=>forbidden());
  const actor=await authorizeBoShell(incoming,env).catch(()=>forbidden());if(!actor.staffMemberId||!actor.permissionKeys.includes(M11_PASS_PERMISSION))forbidden();
  return <BoOpenStudioPassesTdd productionActor={actor.userId}/>;
 }
 if(host.toLowerCase().split(":")[0]!=="bo.staging.pinohouse.art")notFound();
 return <BoOpenStudioPassesTdd/>;
}
