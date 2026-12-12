import {authorizeM11BoOperations} from "./bo-m11-workforce-auth";
import {authorizeBoShell} from "./bo-shell-gate";
import {m11BoNativeBeEnabled} from "./bo-m11-native-be";
import {M11_OPENING_PAGE,m11OpeningPage,openingPageQuery} from "./bo-m11-opening-contract";
import {M11_BO_ROUTE_HEADER,M11_BO_CENTER_HEADER} from "./team-m11-shell-admission";
import type {BoReadEnv} from "./bo-read-handler";
import {notFound,forbidden} from "next/navigation";
export async function authorizeM11OpeningPage(headers:Headers,env:BoReadEnv,path:string,raw:Record<string,string|string[]|undefined>){
 if(!m11BoNativeBeEnabled(env,headers.get("host")??""))notFound();
 const q=openingPageQuery(raw),parsed=q&&m11OpeningPage(path,q),selected=headers.get(M11_BO_CENTER_HEADER);
 if(!parsed||selected===null||headers.get(M11_BO_ROUTE_HEADER)!==M11_OPENING_PAGE||parsed.centerId!==(selected==="none"?null:selected))notFound();
 await authorizeM11BoOperations(headers,env,M11_OPENING_PAGE,parsed.centerId).catch(()=>forbidden());
 return authorizeBoShell(headers,env).catch(()=>forbidden());
}
