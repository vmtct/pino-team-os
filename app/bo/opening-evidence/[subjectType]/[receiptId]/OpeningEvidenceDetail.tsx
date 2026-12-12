"use client";
import {openingReviewActorLabel} from "@/lib/opening-review-actor-label";
import {useEffect,useMemo,useState} from "react";
import {BoFullDetail} from "@/app/bo/components/BoFullDetail";
import {BoProperties} from "@/app/bo/components/BoProperties";
import {useBoCenterSelection} from "@/app/bo/components/registration/BoCenterSelection";
import {createM11OpeningFetcher} from "@/lib/bo-m11-opening-contract";
import {createOpeningEvidenceApi,openingEvidenceApi,newReviewRequestKey,type OpeningEvidenceRow,type EvidenceDetail,type SubjectType} from "@/lib/bo-opening-evidence-api";
import {evidenceProperties,evidenceTime,detailHref,statusLabels,subjectLabels} from "../../OpeningEvidenceStageGate";
import {OpeningEvidenceGallery,EvidenceStatusPill} from "../../OpeningEvidenceGallery";
import styles from "../../OpeningEvidencePresentation.module.css";
import {OpeningEvidenceChecklistTab} from "../../OpeningEvidenceChecklistTab";
import type {OpeningEvidenceLocalReview,OpeningEvidenceProvider} from "../../checklist-local-review";

function Review({row,onSaved,provider=openingEvidenceApi,checklist=false}:{row:OpeningEvidenceRow;onSaved:()=>void;provider?:OpeningEvidenceProvider;checklist?:boolean}){
  const [reason,setReason]=useState(""),[busy,setBusy]=useState(false),[message,setMessage]=useState("");
  const [request,setRequest]=useState<{signature:string;key:string}|null>(null);
  if(!row.canReview||row.status!=="PENDING")return null;
  async function decide(verdict:"APPROVED"|"REJECTED"){
    if(busy)return;
    const note=verdict==="APPROVED"?"":reason.trim();
    if(verdict==="REJECTED"&&note.length<8){setMessage("Lý do từ chối cần ít nhất 8 ký tự.");return;}
    const signature=verdict+"|"+note;
    const key=request?.signature===signature?request.key:newReviewRequestKey();
    setRequest({signature,key});setBusy(true);setMessage("");
    try{await provider.review(row,verdict,note,key);onSaved();}
    catch(e){setMessage(e instanceof Error?e.message:"Chưa thể xác nhận quyết định.");}
    finally{setBusy(false);}
  }
  return <section className={styles.review} aria-label={checklist?"Duyệt toàn bộ Checklist":"Duyệt bằng chứng"}>
    <div className="v24-section-heading"><h4>{checklist?"Duyệt toàn bộ Checklist":"Duyệt bằng chứng"}</h4></div>
    <form className={styles.reviewForm} onSubmit={e=>{e.preventDefault();if((e.nativeEvent as SubmitEvent).submitter?.getAttribute("data-evidence-approve")==="true")void decide("APPROVED");}}>
    <label className={styles.reason}>Lý do từ chối<textarea className="edit-input" placeholder={checklist?"Nhập lý do từ chối Checklist…":"Nhập lý do cần bổ sung ảnh…"} maxLength={1000} value={reason} disabled={busy} onChange={e=>setReason(e.target.value)}/><small>Ít nhất 8 ký tự khi từ chối.</small></label>
    <div className={styles.actions}><button className="secondary-btn" type="button" disabled={busy||reason.trim().length<8} onClick={()=>void decide("REJECTED")}>Từ chối</button>
      <button className="primary-btn" type={checklist?"button":"submit"} onClick={checklist?()=>void decide("APPROVED"):undefined} data-evidence-approve="true" disabled={busy}>{busy?"Đang xử lý…":"Duyệt"}</button></div>
    </form>
    {message?<p role="alert">{message}</p>:null}
  </section>;
}
export default function OpeningEvidenceDetail(props:{subjectType:SubjectType;receiptId:string;activeTab?:string;localReview?:OpeningEvidenceLocalReview;productionActor?:string;productionCenter?:string}){
  const scope=useBoCenterSelection(),centerId=scope?.selected??"";
  const allowed=Boolean(scope&&!scope.loading&&!scope.error&&centerId&&scope.centers.some(c=>c.id===centerId));
  if(!allowed||props.productionActor&&props.productionCenter!==centerId)return <p role="alert">Chọn cơ sở được cấp quyền.</p>;
  return <DetailScope key={JSON.stringify([centerId,props.subjectType,props.receiptId])} centerId={centerId} {...props}/>;
}
function DetailScope({centerId,subjectType,receiptId,activeTab,localReview,productionActor}:{productionActor?:string;centerId:string;subjectType:SubjectType;receiptId:string;activeTab?:string;localReview?:OpeningEvidenceLocalReview}){
  const api=useMemo(()=>productionActor?createOpeningEvidenceApi(createM11OpeningFetcher(centerId,productionActor)):openingEvidenceApi,[centerId,productionActor]);
  const [data,setData]=useState<EvidenceDetail|null>(null),[error,setError]=useState(""),[refresh,setRefresh]=useState(0);
  useEffect(()=>{
    const controller=new AbortController();
    void (localReview?.provider??api).detail(centerId,subjectType,receiptId,controller.signal).then(r=>{
      if(!controller.signal.aborted){setData(r);setError("");}
    }).catch(e=>{if(!controller.signal.aborted){setData(null);setError(e instanceof Error?e.message:"Không thể tải bằng chứng.");}});
    return()=>controller.abort();
  },[centerId,subjectType,receiptId,refresh,localReview,api]);
  if(error)return <p role="alert">{error}</p>;
  if(!data)return <p role="status">Đang tải bằng chứng…</p>;
  const {row,history}=data;
  const reload=()=>{setData(null);setRefresh(v=>v+1);};
  return <BoFullDetail designVariant="business-v25" title={row.subjectLabel} description={subjectLabels[row.subjectType]}
    currentUrl={detailHref(row)} returnTo={"/bo/opening-evidence?centerId="+encodeURIComponent(centerId)}
    activeTab={localReview&&row.subjectType==="CLASS"&&activeTab==="evidence"?"checklist":activeTab} tabs={[
      {id:"overview",label:"Tổng quan",content:<BoProperties items={evidenceProperties(row)}/>},
      ...(localReview&&row.subjectType==="CLASS"?[{id:"checklist",label:"Checklist",content:<section className={styles.evidenceTab+" "+styles.checklistReviewTab} aria-label="Checklist và duyệt"><header className="v24-section-heading"><h4>Kết quả mở lớp</h4><EvidenceStatusPill status={row.status}/></header><OpeningEvidenceChecklistTab receipt={localReview.receipt} photoSources={localReview.photos}/><Review key={row.version} row={row} onSaved={reload} provider={localReview.provider} checklist/></section>}]:[{id:"evidence",label:"Ảnh setup & vòng duyệt",content:<section className={styles.evidenceTab} aria-label="Ảnh setup và vòng duyệt">
        <header className="v24-section-heading"><h4>Ảnh setup &amp; vòng duyệt</h4><EvidenceStatusPill status={row.status}/></header>
        <OpeningEvidenceGallery data={data} formatTime={evidenceTime} localPhotos={localReview?.photos} api={api}/>
        <Review key={row.version} row={row} onSaved={reload} provider={localReview?.provider??api}/>
      </section>}]),
      {id:"history",label:"Lịch sử",content:<section aria-label="Lịch sử bằng chứng">
        {history.map(e=><article key={e.eventId}><BoProperties compact items={[
          {key:"time",label:"Thời gian",value:evidenceTime(e.occurredAt)},
          {key:"actor",label:"Người thực hiện",value:openingReviewActorLabel(e.actorLegalFullName,e.reviewAccountRecorded)},
          {key:"action",label:"Sự kiện",value:e.kind==="SUBMISSION"?(localReview&&row.subjectType==="CLASS"?"Gửi Checklist":"Gửi ảnh"):statusLabels[e.verdict!]},
          {key:"reason",label:e.kind==="SUBMISSION"?"Ghi chú":"Lý do",value:(e.kind==="SUBMISSION"?e.note:e.reason)||"—"},
        ]}/></article>)}
      </section>},
    ]}/>;
}
