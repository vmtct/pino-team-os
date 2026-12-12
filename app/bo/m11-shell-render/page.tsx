import {headers} from "next/headers";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {forbidden,notFound,redirect} from "next/navigation";
import {authorizeM11BoShell} from "@/lib/team-m11-bo-shell-auth";
import {M11_BO_ROUTE_HEADER,m11BoShellModule,type M11ShellEnv} from "@/lib/team-m11-shell-admission";
import {BoShellGateError,type BoShellGateEnv} from "@/lib/bo-shell-gate";
export const dynamic="force-dynamic";
/** Only the exact middleware-owned shell rewrite reaches this page. No domain renderer is mounted. */
export default async function M11BoDeferredPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 const incoming=new Headers(await headers());
 const path=incoming.get(M11_BO_ROUTE_HEADER)??"";
 const moduleEntry=m11BoShellModule(path);
 const query=await searchParams;
 if(!moduleEntry||Object.keys(query).some(k=>k!=="centerId")||(query.centerId!==undefined&&typeof query.centerId!=="string"))notFound();
 let scope:Awaited<ReturnType<typeof authorizeM11BoShell>>;
 try{
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoShellGateEnv&M11ShellEnv};
  scope=await authorizeM11BoShell(incoming,env,path,query.centerId??null);
 }catch(e){
  if(e instanceof BoShellGateError&&e.status===404)notFound();
  if(e instanceof BoShellGateError&&e.code==="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED")redirect("/staff-password/change");
  if(e instanceof BoShellGateError&&e.status===401)redirect("/staff-login");
  forbidden();
 }
 return <section data-m11-shell-only="BO" aria-label={moduleEntry[1]}><div className="page-heading"><h1>{moduleEntry[1]}</h1></div><p>{scope.selected.displayName}</p>
 <div role="status" className="settings-hint">Giao diện đã sẵn sàng. Nghiệp vụ của module này chưa được kích hoạt.</div>
 <p>Không có dữ liệu nghiệp vụ hoặc thao tác ghi trong phiên bản giao diện này.</p>
 {scope.centers.length>1&&<nav aria-label="Cơ sở">{scope.centers.map(c=><a key={c.id} href={path+"?"+new URLSearchParams({centerId:c.id}).toString()} aria-current={c.id===scope.selected.id?"page":undefined}>{c.displayName} </a>)}</nav>}</section>;
}
