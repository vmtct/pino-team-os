"use client";
import {BoProperties} from "@/app/bo/components/BoProperties";
import type {BypassAuditView} from "@/lib/pap2439-opening-bypass-presentation";
/** PAP-2439 local-only read presentation; no submission/review actions. */
export function OpeningEvidenceBypassAudit({view,formatTime}:{view:BypassAuditView;formatTime:(value:string)=>string}){
 return <section className="v24-prop-section" aria-label="Lịch sử vào không mở">
  <header className="v24-section-heading"><h4>Vào không mở</h4><span className={"datatag "+(view.openingState==="OPEN"?"tag-green":"tag-yellow")}>{view.openingLabel}</span><span className="datatag tag-yellow">{view.auditLabel}</span></header>
  <BoProperties compact items={[
   {key:"center",label:"Cơ sở",value:view.subject.centerLabel},
   {key:"occurrence",label:"Buổi học",value:view.subject.subjectLabel+" · "+view.subject.workDate},
   {key:"openedAt",label:"Mở lúc",value:view.openedAt?formatTime(view.openedAt):"—"},
  ]}/>
  {view.openingState==="NOT_OPENED"&&<p role="status">Chưa có lần mở lớp hoặc Checklist đã gửi. Không có nội dung để duyệt.</p>}
  {view.history.map(event=><article key={event.eventId}><BoProperties compact items={[
   {key:"action",label:"Sự kiện",value:event.action},
   {key:"actor",label:"Người thực hiện",value:event.actorLabel},
   {key:"time",label:"Thời gian",value:formatTime(event.occurredAt)},
  ]}/></article>)}
 </section>;
}
