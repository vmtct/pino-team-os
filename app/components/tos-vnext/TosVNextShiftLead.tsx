"use client";
/** PAP-944: context-owned Shift Leader board from actual Core, no fake closeout. */
import TosReadSkeleton from "./TosReadSkeleton";
import {useEffect,useState,useRef} from "react";
import {workforceApi,type LeaderState,type StaffDutyBoard} from "@/lib/workforce-api";
import {dutyContextReadModel} from "./core-adapters";
import {ownShiftLeadDutySummary} from "@/lib/tos-vnext-shift-lead";
import {TosVNextButton,TosVNextCard,TosVNextHeading,TosVNextStatus} from "../tos-ds";
import styles from "./tos-vnext.module.css";
import {ShiftLeadWorkspace} from "./ShiftLeadWorkspace";
import type {ShiftLeadWorkspaceRuntimeModel} from "@/lib/tos-shift-lead-workspace-model";
/** Exact local M1A fixture is injected only by the server-side development entry. */
export function TosVNextShiftLead({centerId,workDate,localFixture=false,runtimeModel}:{centerId:string;workDate:string;localFixture?:boolean;runtimeModel?:ShiftLeadWorkspaceRuntimeModel}){
 if(runtimeModel)return <ShiftLeadWorkspace key={[runtimeModel.scope.userId,runtimeModel.scope.centerId,runtimeModel.kind==="active"?runtimeModel.scope.sessionId:"standby",runtimeModel.scope.workDate].join(':')} runtime={runtimeModel}/>;
 if(localFixture)return <ShiftLeadWorkspace/>;
 return <LiveDutyBoard centerId={centerId} workDate={workDate}/>;
}
function LiveDutyBoard({centerId,workDate}:{centerId:string;workDate:string}){
 const [board,setBoard]=useState<StaffDutyBoard|null>(null);
 const [loading,setLoading]=useState(true);
 const [error,setError]=useState("");
 const [epoch,setEpoch]=useState(0);
 useEffect(()=>{
  let active=true;setLoading(true);setError("");setBoard(null);
  void dutyContextReadModel(centerId,workDate)
   .then(value=>{if(active)setBoard(value)})
   .catch(e=>{if(active)setError(e instanceof Error?e.message:"Không thể tải bảng ca.")})
   .finally(()=>{if(active)setLoading(false)});
  return()=>{active=false};
 },[centerId,workDate,epoch]);
 const summary=board?ownShiftLeadDutySummary(board):null;
 return <>
  <TosVNextHeading title="Trưởng Ca" meta={workDate}/>
  {loading&&<TosReadSkeleton label="Đang tải công việc trong ca" shape="list"/>}
  {error&&<TosVNextCard><p role="alert" className={styles.trainingError}>{error}</p>
   <TosVNextButton variant="secondary" onClick={()=>setEpoch(x=>x+1)}>Thử lại</TosVNextButton></TosVNextCard>}
  {!loading&&!error&&(!board||!summary)&&<TosVNextCard><p role="status" className={styles.secondary}>Core chưa trả bảng nghĩa vụ của ca này.</p><TosVNextButton variant="secondary" onClick={()=>setEpoch(x=>x+1)}>Tải lại nghĩa vụ</TosVNextButton></TosVNextCard>}
  {!loading&&!error&&board&&summary&&<>
   <TosVNextCard><TosVNextHeading title="Nghĩa vụ của ca" meta={summary.dutyCount+" mục"}/>
    <p className={styles.body}>Cần xử lý: {summary.pendingCount} · Đang chặn: {summary.blockingCount}</p>
    <TosVNextStatus>{summary.checkoutAllowed?"Đã kiểm tra nghĩa vụ":"Cần kiểm tra nghĩa vụ"}</TosVNextStatus>
    <p className={styles.secondary}>Danh sách này chỉ hiển thị công việc của bạn trong ca.</p>
   </TosVNextCard>
   <TosVNextCard><TosVNextHeading title="Nhiệm vụ theo ca"/>
    {board.duties.length===0?<p className={styles.secondary}>Core không trả nghĩa vụ nào cho ngày này.</p>:
     board.duties.map(duty=><div key={duty.obligationId} className={styles.trainingCertRow}>
      <strong>{duty.type}</strong><TosVNextStatus>{duty.status}</TosVNextStatus>
      <small>{duty.kind} · nguồn: {duty.sourceDomain} · {duty.blocking?"Có chặn bàn giao":"Theo dõi"}</small>
     </div>)}
   </TosVNextCard>
   <TosVNextCard><TosVNextHeading title="Bàn giao ca"/>
    {!!board.gate.blockers.length&&board.gate.blockers.map((b,i)=>
     <p className={styles.trainingError} key={i}>{b.code} · {b.sourceDomain||"Core"}</p>)}
    {!!summary.unavailableSources.length&&
     <p className={styles.trainingError}>Nguồn Core chưa sẵn sàng: {summary.unavailableSources.join(", ")}</p>}
    {board.centerId===centerId&&board.workDate===workDate&&board.timekeepingSession?.status==="OPEN"&&board.timekeepingSession.workDate===workDate?
     <LeaderHandoff key={[board.staffMemberId,centerId,workDate,board.timekeepingSession.id].join(":")} centerId={centerId} workDate={workDate} sessionId={board.timekeepingSession.id} allowed={summary.checkoutAllowed&&!summary.blockingCount}/>:<p>Chưa có ca đang mở trong ngày này.</p>}
   </TosVNextCard>
  </>}
 </>;
}

function LeaderHandoff({centerId,workDate,sessionId,allowed}:{centerId:string;workDate:string;sessionId:string;allowed:boolean}){
 const [note,setNote]=useState("");
 const [state,setState]=useState<LeaderState|null>(null);
 const [busy,setBusy]=useState(false);
 const [error,setError]=useState("");
 const [reload,setReload]=useState(0);
 const saving=useRef(false);
 useEffect(()=>{
  let active=true;
  setError("");setState(null);
  void workforceApi.leaderHandoff({centerId,workDate,sessionId}).then(({data})=>{if(active)setState(data)})
   .catch(()=>{if(active)setError("Chưa kiểm tra được biên nhận bàn giao.")});
  return()=>{active=false};
 },[centerId,workDate,sessionId,reload]);
 async function submit(){
  if(saving.current||!allowed||!state?.ready||!state.eligible||state.receipt||note.trim().length<3)return;
  saving.current=true;setBusy(true);setError("");
  const scope={centerId,workDate,sessionId};
  try{
   await workforceApi.leaderHandoff(scope,note.trim());
   const {data}=await workforceApi.leaderHandoff(scope);
   if(data.receipt?.sessionId!==sessionId||data.receipt.note!==note.trim())throw Error();
   setState(data);
  }catch{setState(null);setError("Chưa xác minh được kết quả. Kiểm tra lại trước khi gửi tiếp.")}
  finally{saving.current=false;setBusy(false)}
 }
 if(error)return <><p role="alert">{error}</p><TosVNextButton onClick={()=>setReload(x=>x+1)}>Kiểm tra lại</TosVNextButton></>;
 if(!state)return <p role="status">Đang kiểm tra bàn giao…</p>;
 if(state.receipt)return <div role="status"><strong>Đã ghi nhận bàn giao</strong><p>{state.receipt.note}</p></div>;
 if(!state.eligible)return <p>Chỉ Trưởng Ca được phân công mới có thể bàn giao.</p>;
 if(!allowed||!state.ready)return <p>Cần hoàn tất nghĩa vụ và kiểm tra điều kiện kết ca trước khi bàn giao.</p>;
 return <><label>Ghi chú bàn giao<textarea value={note} maxLength={500} disabled={busy} onChange={e=>setNote(e.target.value)}/></label>
 <p className={styles.secondary}>Ghi nhận bàn giao không kết thúc chấm công.</p>
 <TosVNextButton disabled={busy||note.trim().length<3} onClick={()=>void submit()}>{busy?"Đang xác minh…":"Xác nhận bàn giao"}</TosVNextButton></>
}
