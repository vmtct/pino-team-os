"use client";
import { useEffect, useMemo, useState, type ReactNode } from "react";
import { FontAwesomeIcon } from "@fortawesome/react-fontawesome";
import { faArrowRight, faCamera, faCheck, faChevronRight, faDoorOpen, faHeart, faHouse, faMagnifyingGlass, faShieldHalved, faStar, faUserCheck, faXmark } from "@fortawesome/free-solid-svg-icons";
import { OpsFrame, type OpsTab } from "./OpsV4Body";
import {Initials} from "./OpsInitials";
import ReceptionOpenShift from "./ReceptionV4OpenShift";
import {readReceptionReady,receptionCorrectionNotice,type ReceptionReadySlot,type ReceptionReadyReceipt,type ReceptionReadyState } from "@/lib/tos-reception-ready-client";

import {unavailableOpsReadModel,type OpsReadModel,type ArrivalStatus,type OpsGuest} from "@/lib/tos-ops-v4-view-model";
import css from "./ops.module.css";
import type {ReceptionShiftScope} from "@/lib/tos-reception-day-api";
import {AppSheet} from "../tos-ds";

type Tab = "overview" | "arrivals" | "pinoria";
const TABS: OpsTab[] = [
  { id:"overview", label:"Hôm nay", icon:faHouse },
  { id:"arrivals", label:"Đón / Trả", icon:faUserCheck },
  { id:"pinoria", label:"Pinoria", icon:faStar },
];
const labels:Record<ArrivalStatus,string>={EXPECTED:"Chưa đến",ARRIVED:"Đang ở PINO",LEFT:"Đã về"};
export default function ReceptionV4Presentation({centerName,profileLabel,workDate,shiftTime,visitLookup,slots,model=unavailableOpsReadModel(),initialTab="overview",initialReadOnly=false,compactArrivalIntro=false,activityLoaded=model.loaded,expectedComplete=true,wishSupportedCount=null,showDayList=false,wishCandidates,wishEnabled=false,renderWish,renderHandover,renderArrival,overviewScope}:{centerName:string;profileLabel:string;workDate:string;shiftTime:string;visitLookup?:ReactNode;slots?:readonly ReceptionReadySlot[];model?:OpsReadModel;initialTab?:Tab;initialReadOnly?:boolean;compactArrivalIntro?:boolean;activityLoaded?:boolean;expectedComplete?:boolean;wishSupportedCount?:number|null;showDayList?:boolean;wishCandidates?:readonly {learnerId:string;visitId:string}[];wishEnabled?:boolean;renderWish?:(guest:OpsGuest,visitId:string)=>ReactNode;renderArrival?:(guest:OpsGuest)=>ReactNode;renderHandover?:(guest:OpsGuest,onDone:()=>void)=>ReactNode;overviewScope?:ReceptionShiftScope|null}){
  const state=model,guests=model.guests;
  const [readOnly,setReadOnly]=useState(initialReadOnly);
  const [readyReceipt,setReadyReceipt]=useState<ReceptionReadyReceipt|null>(null);
  const [verified,setVerified]=useState<{key:string;state:ReceptionReadyState|null}|null>(null);
  const chosenSlot=slots?.find(s=>s.centerId===readyReceipt?.center_id&&s.workDate===readyReceipt?.work_date&&s.shiftTemplateId===readyReceipt?.shift_template_id)??slots?.[0];
  const selectedCenter=chosenSlot?.centerId,selectedDate=chosenSlot?.workDate,selectedTemplate=chosenSlot?.shiftTemplateId;
  const selectedKey=JSON.stringify([selectedCenter,selectedDate,selectedTemplate]);
  useEffect(()=>{
    if(!readOnly||!selectedCenter||!selectedDate||!selectedTemplate)return;
    const controller=new AbortController();
    void readReceptionReady({centerId:selectedCenter,workDate:selectedDate,shiftTemplateId:selectedTemplate},controller.signal).then(state=>{
      if(!controller.signal.aborted)setVerified({key:selectedKey,state});
    }).catch(()=>{if(!controller.signal.aborted)setVerified({key:selectedKey,state:null});});
    return()=>controller.abort();
  },[readOnly,selectedCenter,selectedDate,selectedTemplate,selectedKey]);
  const current=verified?.key===selectedKey?verified.state:null;
  const correction=current?.state==="READY"?receptionCorrectionNotice(current.history):null;
  const [tab,setTab]=useState<Tab>(initialTab);
  const [filter,setFilter]=useState<"ALL"|ArrivalStatus>("ALL");
  const [query,setQuery]=useState("");
  const [shiftDrilldown,setShiftDrilldown]=useState(false);
  const [selectedId,setSelectedId]=useState<string|null>(null);
  const [wishSelection,setWishSelection]=useState<{learnerId:string;visitId:string}|null>(null);
  const [guardianConfirmed,setGuardianConfirmed]=useState(false);
  const [notice,setNotice]=useState("");
  useEffect(()=>{if(!notice)return;const timer=window.setTimeout(()=>setNotice(""),2900);return()=>window.clearTimeout(timer);},[notice]);
  const counts=useMemo(()=>{
    const values=guests.map(g=>state.attendance[g.id]);
    return {EXPECTED:values.filter(v=>v==="EXPECTED").length,ARRIVED:values.filter(v=>v==="ARRIVED").length,LEFT:values.filter(v=>v==="LEFT").length};
  },[state.attendance,guests]);
  const shiftKnown=overviewScope!==null;
  const shownCounts=overviewScope?{EXPECTED:overviewScope.EXPECTED.length,ARRIVED:overviewScope.ARRIVED.length,LEFT:overviewScope.LEFT.length}:counts;
  const drilldownKnown=!shiftDrilldown||shiftKnown;
  const results=guests.filter(g=>(!shiftDrilldown||overviewScope===undefined||(overviewScope!==null&&filter!=="ALL"&&overviewScope[filter].includes(g.id)))&&(filter==="ALL"||state.attendance[g.id]===filter)&&(g.name+" "+g.className+" "+g.room).toLocaleLowerCase("vi").includes(query.toLocaleLowerCase("vi")));
  const selected=guests.find(g=>g.id===selectedId);

  const wishCandidateMap=new Map((wishCandidates??[]).map(v=>[v.learnerId,v.visitId]));
  const wishGuest=wishEnabled&&wishSelection&&wishCandidateMap.get(wishSelection.learnerId)===wishSelection.visitId?guests.find(g=>g.id===wishSelection.learnerId):undefined;
  function openFilter(value:ArrivalStatus){setShiftDrilldown(true);setFilter(value);setQuery("");setTab("arrivals");}
  function closeDetail(){setSelectedId(null);setGuardianConfirmed(false);}
  function openDetail(id:string){setSelectedId(id);setGuardianConfirmed(false);}
  if(!readOnly)return <ReceptionOpenShift centerName={centerName} shiftTime={shiftTime} slots={slots} initialTemplateId={readyReceipt?.shift_template_id??""} onReady={receipt=>{setVerified(null);setReadyReceipt(receipt);setReadOnly(true);}} onBypass={()=>{setVerified(null);setReadyReceipt(null);setReadOnly(true);}}/>;
  return <OpsFrame app="reception" title="Tiếp Tân" tabs={TABS} tab={tab} onTab={value=>{setWishSelection(null);setShiftDrilldown(false);setTab(value as Tab);}} notice={notice}>
    {tab==="overview"&&<>
      <div className={css.intro}><span className={css.eyebrow}>{workDate}</span><h2 className={css.title}>Xin chào, {profileLabel||"bạn"} 👋</h2><p className={css.lead}>Học viên đến và về trong ca trực hôm nay.</p></div>
      <div className={css.openedStrip}><div><strong>{current?.state==="READY"?"Đã xác nhận mở ca":current?.state==="NOT_READY"?"Đang xem quầy · Chưa xác nhận mở ca":"Đang xem quầy · Chưa xác minh"}</strong><small>{centerName} · {shiftTime}</small>{correction?<><span className={css.badge} data-state="waiting">{correction.label}</span>{correction.reason?<small>{correction.reason}</small>:null}</>:null}</div><button className={css.photoBadge} type="button" onClick={()=>{setVerified(null);setReadOnly(false);}}><FontAwesomeIcon icon={faCamera}/> {correction?.rejected?"Bổ sung ảnh":"Ảnh setup"}</button></div>
      <div className={css.stats} aria-label="Tình trạng học viên hôm nay">
        <button type="button" className={css.stat} onClick={()=>openFilter("EXPECTED")} aria-label={"Xem "+(model.loaded&&shiftKnown&&expectedComplete?shownCounts.EXPECTED:"chưa xác minh")+" học viên chưa đến"}><strong>{model.loaded&&shiftKnown&&expectedComplete?shownCounts.EXPECTED:"—"}</strong><span>Chưa đến <FontAwesomeIcon icon={faChevronRight}/></span></button>
        <button type="button" className={css.stat} onClick={()=>openFilter("ARRIVED")} aria-label={"Xem "+(model.loaded&&shiftKnown?shownCounts.ARRIVED:"chưa xác minh")+" học viên đang ở PINO"}><strong>{model.loaded&&shiftKnown?shownCounts.ARRIVED:"—"}</strong><span>Đang ở PINO <FontAwesomeIcon icon={faChevronRight}/></span></button>
        <button type="button" className={css.stat} onClick={()=>openFilter("LEFT")} aria-label={"Xem "+(model.loaded&&shiftKnown?shownCounts.LEFT:"chưa xác minh")+" học viên đã về"}><strong>{model.loaded&&shiftKnown?shownCounts.LEFT:"—"}</strong><span>Đã về <FontAwesomeIcon icon={faChevronRight}/></span></button>
      </div>
      <section className={css.actionGrid}>
        <button className={css.actionTile} onClick={()=>{setShiftDrilldown(false);setTab("arrivals");setFilter("ALL");setQuery("");}}><FontAwesomeIcon icon={faUserCheck}/><strong>Đón / Trả học viên</strong><small>Xác nhận đến và bàn giao</small></button>
        <button className={css.actionTile} onClick={()=>setTab("pinoria")}><FontAwesomeIcon icon={faStar}/><strong>Wish Pinoria</strong><small>{wishSupportedCount??"—"} đã hỗ trợ trong ca</small></button>
      </section>
      <section className={css.panel}><div className={css.panelTitle}><h3>Hoạt động trong ca</h3><span>{activityLoaded?"Trong ca":model.loaded&&!shiftKnown?"Chưa xác minh khung giờ ca":"Chưa tải được"}</span></div>
        {model.loaded&&!shiftKnown&&<p>Thống kê theo ca chưa có. Xem danh sách cả ngày tại Đón / Trả.</p>}<div className={css.activity}>{state.events.slice(0,5).map(x=><div className={css.activityItem} key={x.id}><i className={css.activityDot}/><span>{x.text}</span><small>{x.time}</small></div>)}</div>
      </section>
      <div className={css.callout}><strong><FontAwesomeIcon icon={faShieldHalved}/> Bàn giao an toàn</strong><span>Xác minh trực tiếp người đón trước khi checkout. Thao tác bàn giao chưa khả dụng khi chưa xác minh quyền và danh tính người đón.</span></div>

    </>}
    {tab==="arrivals"&&<>
      <div className={css.intro}><span className={css.eyebrow}>ĐÓN / TRẢ · {centerName}</span><h2 className={css.title}>Danh sách hôm nay</h2>{!compactArrivalIntro&&<p className={css.lead}>Chọn học viên để ghi nhận đã đến hoặc xác nhận bàn giao.</p>}</div>
      {visitLookup}
      {(!visitLookup||showDayList)&&<>
      <div className={css.search+" "+css.receptionSearch}><FontAwesomeIcon icon={faMagnifyingGlass}/><input className={css.input} placeholder="Tìm tên, lớp hoặc phòng…" value={query} onChange={e=>setQuery(e.target.value)}/></div>
      <div className={css.filters}>{([["ALL","Tất cả"],["EXPECTED","Chưa đến"],["ARRIVED","Đang ở PINO"],["LEFT","Đã về"]] as const).map(([value,label])=><button type="button" key={value} className={css.filter} aria-pressed={filter===value} onClick={()=>{setShiftDrilldown(false);setFilter(value);}}>{label}</button>)}</div>
      <section className={css.panel}><div className={css.panelTitle}><h3>Học viên</h3><span>{model.loaded&&drilldownKnown&&((filter!=="EXPECTED"&&filter!=="ALL")||expectedComplete)?results.length:"—"} kết quả</span></div>
        {results.length?<div className={css.list}>{results.map(g=><button type="button" className={css.listRow+" "+css.listRowButton} key={g.id} onClick={()=>openDetail(g.id)}>
          <Initials text={g.initials}/><div className={css.rowCopy}><strong>{g.name}</strong><small>{g.classTime} · {g.className}</small><small>{g.room}</small></div>
          <span className={css.badge} data-state={state.attendance[g.id]}>{labels[state.attendance[g.id]]}</span><FontAwesomeIcon className={css.chevron} icon={faChevronRight}/>
        </button>)}</div>:<div className={css.empty}>{model.loaded&&drilldownKnown&&((filter!=="EXPECTED"&&filter!=="ALL")||expectedComplete)?"Không có học viên phù hợp với bộ lọc.":"Chưa tải được danh sách đón / trả."}</div>}
      </section>
      </>}
    </>}
    {tab==="pinoria"&&<>
      <div className={css.intro}><span className={css.eyebrow}>PINORIA · TIẾP TÂN</span><h2 className={css.title}>Wish tại quầy</h2><p className={css.lead}>Hỗ trợ các yêu cầu tương tác Pinoria tại quầy.</p></div>
      <div className={css.stats}><div className={css.stat}><strong>{wishSupportedCount??"—"}</strong><span>Đã hỗ trợ trong ca</span></div></div>
      <section className={css.panel}><div className={css.panelTitle}><h3>Học viên đang ở PINO</h3></div>
        <div className={css.list}>{guests.filter(g=>wishCandidateMap.has(g.id)).map(g=><div className={css.listRow} key={g.id}><Initials text={g.initials}/><div className={css.rowCopy}><strong>{g.name}</strong><small>Wish · tương tác Pinoria</small><span className={css.badge} data-state="ARRIVED">Đang ở PINO</span></div><button className={css.secondary} type="button" disabled={!wishEnabled||!renderWish} onClick={()=>setWishSelection({learnerId:g.id,visitId:wishCandidateMap.get(g.id)!})}>Xử lý</button></div>)}</div>
        {!wishCandidateMap.size&&<div className={css.empty}>{model.loaded?"Không có học viên đang ở PINO.":"Chưa tải được học viên."}</div>}
      </section>
      {wishGuest&&wishSelection&&renderWish?.(wishGuest,wishSelection.visitId)}
      <div className={css.callout}><strong><FontAwesomeIcon icon={faHeart}/> {wishEnabled&&wishCandidates?"Xác nhận Wish":"Thao tác chưa khả dụng"}</strong><span>Wish chỉ được xử lý sau khi có quyền và xác nhận từ hệ thống.</span></div>
      <button className={css.secondary} onClick={()=>setNotice("Trạm TOS mở riêng từ TOS Home trên desktop.")}>Trạm TOS là ứng dụng desktop <FontAwesomeIcon icon={faArrowRight}/></button>
    </>}
    {selected&&<AppSheet title="Hồ sơ Đón / Trả" onClose={closeDetail}>
        <div className={css.row}><Initials text={selected.initials}/><div className={css.rowCopy}><strong className={css.selectedGuestName}>{selected.name}</strong><small>{selected.className}</small></div><span className={css.badge} data-state={state.attendance[selected.id]}>{labels[state.attendance[selected.id]]}</span></div>
        <div className={css.kv}><div><span>Lịch học</span><strong>{selected.classTime}</strong></div><div><span>Phòng</span><strong>{selected.room}</strong></div><div><span>Người đón</span><strong>{selected.guardian}</strong></div><div><span>Trạng thái</span><strong>{labels[state.attendance[selected.id]]}</strong></div></div>
        {state.attendance[selected.id]==="EXPECTED"&&(renderArrival?renderArrival(selected):<p role="status">Chọn học viên ở mục Check-in để xác nhận khi học viên có mặt.</p>)}
        {state.attendance[selected.id]==="ARRIVED"&&(renderHandover?renderHandover(selected,closeDetail):<><div className={css.callout}><strong><FontAwesomeIcon icon={faShieldHalved}/> Xác minh người đón</strong><span>Người đón: {selected.guardian}. Bắt buộc xác minh trực tiếp và được hệ thống cho phép.</span></div>
          <label className={css.fieldLabel}><span><input type="checkbox" disabled={showDayList} checked={guardianConfirmed} onChange={e=>setGuardianConfirmed(e.target.checked)}/> Đã xác minh người đón</span></label>
          <button className={css.primary} disabled><FontAwesomeIcon icon={faCheck}/> Checkout & bàn giao</button></>)}
        {state.attendance[selected.id]==="LEFT"&&<div className={css.callout}><strong>Đã rời PINO House</strong></div>}
    </AppSheet>}
  </OpsFrame>;
}
