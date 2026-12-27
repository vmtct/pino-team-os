"use client";
/**
 * PAP-940: VNext Home presentation only, using the Founder-approved TOS Home
 * layout rather than copying prototype-only CSS. Core owns all permissions.
 * The caller must enforce app access again before routing/opening a feature.
 */
import TosReadSkeleton from "./TosReadSkeleton";
import {useEffect,useRef,useState} from "react";
import type {Assignment} from "@/lib/workforce-api";
import {shortDisplayName} from "@/lib/display-name";
import {LogoutButton} from "@/app/components/tos-shell/LogoutButton";
import {SupportSessionBanner} from "@/app/components/tos-shell/SupportSessionBanner";
import {APP_ICON_BASE,SIX_TOS_APPS,appIcon,type TosVNextAppId} from "./identity";
import home from "./home.module.css";
import {AppPhoneFrame} from "../tos-ds";
import shell from "./tos-vnext.module.css";

type HomeProps={
 profileLabel?:string|null;
 centerName?:string|null;
 authorizedCenters:readonly {id:string;displayName:string}[];
 selectedCenterId:string;
 onCenterChange:(centerId:string)=>void;
 nextAssignment?:Assignment|null;
 founderMode?:boolean;
 busy:boolean;
 scheduleLoading?:boolean;
 allowed:(app:TosVNextAppId)=>boolean;
 onOpen:(app:TosVNextAppId)=>void;
 inboxUser?:string|null;
 notice?:string;
};
const backBase=APP_ICON_BASE.replace(/\/$/,"");
function shiftHours(assignment:Assignment|null|undefined){
 if(!assignment)return "";
 const time=(iso:string|null|undefined)=>iso?.split("T").at(-1)?.slice(0,5)||"";
 const start=time(assignment.effectiveStartLocal)||time(assignment.shift?.startLocalTime);
 const end=time(assignment.effectiveEndLocal)||time(assignment.shift?.endLocalTime);
 return start&&end?`${start}–${end}`:"";
}
export function TosVNextHome({profileLabel,centerName,authorizedCenters,selectedCenterId,onCenterChange,nextAssignment,founderMode=false,busy,scheduleLoading=false,allowed,onOpen,inboxUser,notice}:HomeProps){
 const settingsButton=useRef<HTMLButtonElement>(null),settingsMenu=useRef<HTMLElement>(null);
 const [backgroundReady,setBackgroundReady]=useState(false);
 const [settingsOpen,setSettingsOpen]=useState(false);
 useEffect(()=>{if(!settingsOpen)return;
 settingsMenu.current?.querySelector<HTMLElement>("button,select")?.focus();
 const key=(e:KeyboardEvent)=>{if(e.key==="Escape"){setSettingsOpen(false);settingsButton.current?.focus()}};
 const outside=(e:PointerEvent)=>{if(e.target instanceof Node&&!settingsMenu.current?.contains(e.target)&&!settingsButton.current?.contains(e.target))setSettingsOpen(false)};
 document.addEventListener("keydown",key);document.addEventListener("pointerdown",outside);
 return()=>{document.removeEventListener("keydown",key);document.removeEventListener("pointerdown",outside)};
 },[settingsOpen]);
 const [broken,setBroken]=useState<Partial<Record<TosVNextAppId,boolean>>>({});
 useEffect(()=>{
  let live=true;
  const img=new Image();
  img.onload=()=>{if(live)setBackgroundReady(true)};
  img.onerror=()=>{if(live)setBackgroundReady(false)};
  img.src=backBase+"/Background.jpg";
  return()=>{live=false};
 },[]);
 const name=shortDisplayName(profileLabel)||"bạn";
 const shiftText=shiftHours(nextAssignment);
 const inbox=useRef<HTMLDialogElement>(null);
 const [seen,setSeen]=useState("");
 const receipt=!busy&&!scheduleLoading&&!founderMode&&inboxUser&&selectedCenterId&&
 authorizedCenters.some(c=>c.id===selectedCenterId)&&allowed("shift")&&
 nextAssignment?.centerId===selectedCenterId&&nextAssignment.status==="ACTIVE"
 ?JSON.stringify(["tos.shift.v1",inboxUser,selectedCenterId,nextAssignment.id,nextAssignment.workDate,shiftText]):"";
 useEffect(()=>{
  try{setSeen(receipt&&sessionStorage.getItem(receipt)==="1"?receipt:"")}catch{setSeen("")}
 },[receipt]);
 const markRead=()=>{if(!receipt)return;setSeen(receipt);try{sessionStorage.setItem(receipt,"1")}catch{/* in-memory only */}};

 return <AppPhoneFrame app="home"><main className={home.screen} data-tos-vnext-home="six-apps">
  <SupportSessionBanner />
  <div className={`${home.background} ${backgroundReady?home.backgroundLoaded:""}`}
   style={backgroundReady?{backgroundImage:`url("${backBase}/Background.jpg")`}:undefined} aria-hidden="true"/>
  <div className={home.content}>
   <header className={home.header}>
    <div className={home.greeting}>
     <span className={home.avatar}>{Array.from(name)[0]?.toUpperCase()??"P"}</span>
     <div><span className={home.kicker}>PINO · TEAM OPS</span><h1>Xin chào, {name}</h1></div>
    </div>
    <div className={home.headerActions}>
     <button type="button" className={home.headerButton} aria-label="Thông báo"
      onClick={()=>inbox.current?.showModal()}>♧{receipt&&seen!==receipt?" •":""}</button>
     <dialog key={JSON.stringify([inboxUser,selectedCenterId])} ref={inbox} aria-label="Thông báo ca làm" className={home.inbox}>
      <h2>Thông báo</h2>
      {busy||scheduleLoading?<TosReadSkeleton label="Đang tải ca" shape="line"/>:
       receipt&&nextAssignment?<article>
        <strong>Ca được phân công</strong>
        <p>{centerName} · {nextAssignment.workDate.split("-").reverse().join("/")} · {shiftText}</p>
        {seen===receipt?<span>Đã đọc</span>:<button type="button" onClick={markRead}>Đánh dấu đã đọc</button>}
        <button type="button" onClick={()=>{markRead();inbox.current?.close();onOpen("shift")}}>Mở Ca Làm</button>
       </article>:<p>Không có thông báo ca làm.</p>}
      <form method="dialog"><button>Đóng</button></form>
     </dialog>
     <button ref={settingsButton} type="button" className={home.headerButton} aria-label="Cài đặt"
      aria-expanded={settingsOpen} aria-controls="tos-vnext-home-settings" onClick={()=>setSettingsOpen(v=>!v)}>⚙</button>
     {settingsOpen&&<section ref={settingsMenu} id="tos-vnext-home-settings" aria-label="Cài đặt" className={shell.homeSettingsMenu}>
    <span>{profileLabel||"Tài khoản TOS"}</span>
    {authorizedCenters.length>1&&<label className={shell.homeCenterLabel}>Trung tâm
     <select value={selectedCenterId} disabled={busy} onChange={e=>{onCenterChange(e.target.value);setSettingsOpen(false)}}>
      {authorizedCenters.map(c=><option key={c.id} value={c.id}>{c.displayName}</option>)}
     </select>
    </label>}
    <LogoutButton className={shell.homeLogout}/>
     </section>}
    </div>
   </header>
   <button type="button" className={home.shiftCard} disabled={busy||!allowed("shift")}
    aria-label={busy||!allowed("shift")?"Chưa xác minh tài khoản hoặc cơ sở":"Mở Ca Làm"}
    onClick={()=>onOpen("shift")}>
    <span className={home.shiftTopline}><span className={home.statusDot}/>
     <strong>{founderMode?"Founder · Giám sát TOS":busy||scheduleLoading?<TosReadSkeleton label="Đang tải ca" shape="line"/>:nextAssignment?"Ca được phân công":"Chưa có ca sắp tới"}</strong>
     <b className={home.shiftTime}>{shiftText}</b><span className={home.shiftChevron}>›</span>
    </span>
    <span className={home.shiftPlace}>{busy&&!centerName?<TosReadSkeleton label="Đang tải cơ sở" shape="line"/>:<>⌖ &nbsp; {centerName||"Chưa xác định trung tâm"}</>}
     {nextAssignment&&<><span className={home.separator}>·</span>{nextAssignment.shift?.displayLabel||nextAssignment.workDate}</>}
    </span>
   </button>
   <section className={home.appsSection} aria-label="Ứng dụng PINO">
    <div className={home.sectionHeading}><h2>Ứng dụng</h2><span>{SIX_TOS_APPS.length} apps</span></div>
    <div className={home.appGrid}>
     {SIX_TOS_APPS.map(app=>{
      const enabled=!busy&&allowed(app.id);
      return <button key={app.id} type="button" className={`${home.appTile} ${!enabled?home.disabled:""}`}
       disabled={!enabled} aria-label={enabled?`Mở ${app.title}`:`${app.title} chưa có quyền`}
       onClick={()=>onOpen(app.id)}>
       <span className={home.iconFrame}>
        {!broken[app.id]?
         // eslint-disable-next-line @next/next/no-img-element
         <img className={home.appImage} src={appIcon(app.id)} alt=""
          onError={()=>setBroken(old=>({...old,[app.id]:true}))}/>:
         <span className={shell.homeIconFallback} aria-hidden="true">{app.title.slice(0,1)}</span>}
        {!enabled&&<span className={home.lockBadge} aria-hidden="true">⌑</span>}
       </span>
       <span className={home.appLabel}>{app.title}</span>
      </button>;
     })}
    </div>
   </section>
   <footer className={home.footer}><span className={home.footerPill}>PINO TEAM</span><span>Team Operations</span></footer>
  </div>
  {notice&&<div className={home.toast} role="status" aria-live="polite">{notice}</div>}
 </main></AppPhoneFrame>;
}
