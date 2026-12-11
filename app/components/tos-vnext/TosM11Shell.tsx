"use client";
import {useState} from "react";
import {TosVNextHome} from "./TosVNextHome";
import {TosVNextFrame,TosVNextAppHeader,TosVNextContent,TosVNextCard} from "../tos-ds/TosDesignSystem";
import {TOS_VNEXT_DEFAULT_PATH,resolveTosVNextStaticPath} from "@/lib/tos-vnext-pathnames";
import {M11_TOS_SHELL_TABS,type M11ShellCenter} from "@/lib/team-m11-shell-admission";
import {appIdentity,type TosVNextAppId} from "./identity";
type Props={path:string;center:M11ShellCenter;centers:M11ShellCenter[]};
const href=(path:string,id:string)=>path+"?"+new URLSearchParams({centerId:id}).toString();
/** Real approved chrome, no operation components, domain API fetch, or simulated result. */
export function TosM11Shell({path,center,centers}:Props){
 const [notice,setNotice]=useState("");
 const route=resolveTosVNextStaticPath(path);
 if(!route)return null;
 const home=()=>window.location.assign(href("/tos",center.id));
 const open=(app:TosVNextAppId)=>window.location.assign(href(TOS_VNEXT_DEFAULT_PATH[app],center.id));
 if(route.app==="home")return <TosVNextHome shellOnly profileLabel="Staff" centerName={center.displayName} authorizedCenters={centers} selectedCenterId={center.id}
  onCenterChange={id=>{if(centers.some(c=>c.id===id))window.location.assign(href("/tos",id));}} busy={false}
  allowed={()=>true} onOpen={open} onNotify={()=>setNotice("Thông báo nghiệp vụ chưa được kích hoạt.")} notice={notice||"Phiên bản giao diện · Nghiệp vụ đang hoàn thiện."}/>;
 return <TosVNextFrame app={route.app}><TosVNextAppHeader app={route.app} station={center.displayName} onHome={home}/>
  <TosVNextContent><nav aria-label="Tabs">{M11_TOS_SHELL_TABS[route.app].map(([p,label])=><a key={p} href={href(p,center.id)} aria-current={p===route.path?"page":undefined}>{label} </a>)}</nav>
  <TosVNextCard><section data-m11-shell-only="TOS" role="status"><h2>{appIdentity(route.app).title}</h2><p>Giao diện đã sẵn sàng. Nghiệp vụ chưa được kích hoạt.</p><p>Không có thao tác đọc/ghi nghiệp vụ tại màn hình này.</p></section></TosVNextCard></TosVNextContent></TosVNextFrame>;
}
