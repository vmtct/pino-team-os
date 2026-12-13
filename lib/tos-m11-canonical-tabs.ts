/** PAP-2450 URL-only tab bridge; no identity, grant or domain operation. */
import {resolveTosVNextStaticPath,tosVNextTabPath,type TosVNextStaticRoute} from "./tos-vnext-pathnames";
import {tosVNextScopedHref} from "./tos-vnext-canonical-entry";
import {tosV4StagingHost} from "./tos-v4-staging-host";
export type TosM11TabbedApp="reception"|"station"|"training";
type TosM11TabsByApp={ [A in TosM11TabbedApp]: Extract<TosVNextStaticRoute,{app:A}>["tab"] };
export type TosM11Tab<A extends TosM11TabbedApp>=TosM11TabsByApp[A];
export function readTosM11CanonicalTab<A extends TosM11TabbedApp>(url:URL,app:A,centerId:string):TosM11Tab<A>|null{
 if(url.protocol!=="https:"||!tosV4StagingHost(url.host)||url.username||url.password||url.hash||
    !/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i.test(centerId)||
    url.searchParams.size!==1||url.searchParams.getAll("centerId").length!==1||url.searchParams.get("centerId")!==centerId)return null;
 const route=resolveTosVNextStaticPath(url.pathname);
 if(!route||route.app!==app||route.path!==url.pathname)return null;
 return route.tab as TosM11Tab<A>;
}
export function nextTosM11CanonicalTabHref<A extends TosM11TabbedApp>(url:URL,app:A,centerId:string,tab:TosM11Tab<A>):string|null{
 if(readTosM11CanonicalTab(url,app,centerId)===null)return null;
 const path=tosVNextTabPath<TosM11TabbedApp>(app,tab);
 return path?tosVNextScopedHref(path,centerId):null;
}
