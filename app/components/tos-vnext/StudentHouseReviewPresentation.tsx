"use client";
/** Extracted from exact Gate1A fd2e32dd presentation. Shared renderer, no route/auth/IO. */
import {useState,useEffect} from "react";
import {StudentHouseStationReview,StudentHouseDressingReview,useStudentHouseReview} from "@/scripts/native-m1-local/pap2768-student-house-review";
import {createGiftJourney,observeReviewArrival,advanceGiftPresentation} from "@/lib/pap2768-student-house-journey-review";
import {GIFT_REVIEW_CENTER} from "@/lib/pap2768-student-house-gift-review";
import {unavailableOpsReadModel} from "@/lib/tos-ops-v4-view-model";
import {AmbientHouseRuntime} from "@/app/pinoria-tv/ambient-house-runtime";
import "./student-house-review.css";
const defaultTvState=advanceGiftPresentation(observeReviewArrival(createGiftJourney(3)));
function Preview({count,reset,milestone,onHome}:{count:number;reset:()=>void;milestone:"M1A"|"M1B";onHome:()=>void}){
 const review=useStudentHouseReview(count);
 const [mirror,setMirror]=useState(false);
 const [desktop,setDesktop]=useState(false);
 useEffect(()=>{const f=()=>setDesktop(innerWidth>=900);f();addEventListener("resize",f);return()=>removeEventListener("resize",f);},[]);
 const phase=review.state.phase;
 const model={...unavailableOpsReadModel(),loaded:true,guests:[{id:"PAP2768-STUDENT-MOCK",name:"Học viên mẫu",initials:"HV",className:"Mỹ thuật mẫu",classTime:"16:00",room:"Phòng mẫu",guardian:"Người giám hộ mẫu"}],attendance:{"PAP2768-STUDENT-MOCK":phase==="WAITING"?"EXPECTED" as const:phase==="FAREWELL"||phase==="DONE"?"LEFT" as const:"ARRIVED" as const}};
 return <><div className="pap2768-review-tools" data-tos-system data-pap2768-review-tools>
 <div><strong>{milestone} · Dữ liệu mô phỏng</strong><small>Chỉ Tổng quan · Không tạo Visit hay grant thật · {phase}</small></div>
 <div className="pap2768-review-actions">
 {phase==="WAITING"?<button onClick={review.arrival}>Mô phỏng check-in</button>:null}
 {phase==="HELLO"||phase==="CONFIRMED"||phase==="FAREWELL"?<button onClick={review.advance}>Tiếp cảnh</button>:null}
 {review.state.pending?<><button onClick={()=>review.complete("CONFIRM")}>Phản hồi thành công</button><button onClick={()=>review.complete("FAIL")}>Mô phỏng lỗi</button></>:null}
 {phase!=="WAITING"&&phase!=="FAREWELL"&&phase!=="DONE"?<button onClick={review.checkout}>Mô phỏng check-out</button>:null}
 <button onClick={()=>setMirror(!mirror)}>{mirror?"Quay về Trạm":"Xem TV mô phỏng"}</button><button onClick={reset}>Lượt mới</button>
 </div></div>
 {mirror?<main data-tos-system className="pap2768-mirror" aria-label="TV mô phỏng chỉ trình chiếu">
 {phase==="CHOICE"||phase==="CONFIRMED"?<StudentHouseDressingReview state={review.state} viewerAllowed/>:<><AmbientHouseRuntime actors={[]} showText={false}/><div className="pap2768-phase">{phase==="HELLO"?"Chào học viên mẫu!":phase==="FAREWELL"?"Hẹn gặp lại học viên mẫu!":"Ambient House"}<small>Mock lifecycle · chưa nối TV runtime</small></div></>}
 </main>:null}<div hidden={mirror}><StudentHouseStationReview review={review} operatorAllowed host={{onHome,desktop,centerName:"Cần Thơ · Mẫu",centerId:GIFT_REVIEW_CENTER,authorizedCenterIds:[GIFT_REVIEW_CENTER],model,initialTab:"overview",localReview:true}}/></div>
 </>;
}
function StationPreview({milestone,onHome}:{milestone:"M1A"|"M1B";onHome:()=>void}){const [fixture,setFixture]=useState({count:3,epoch:0});return <><div className="pap2768-count" data-tos-system><label>Số món mô phỏng <select value={fixture.count} onChange={e=>setFixture(s=>({count:Number(e.target.value),epoch:s.epoch+1}))}>{[0,1,2,3].map(n=><option key={n} value={n}>{n}</option>)}</select></label></div><Preview key={fixture.epoch} milestone={milestone} onHome={onHome} count={fixture.count} reset={()=>setFixture(s=>({...s,epoch:s.epoch+1}))}/></>;}

export function StudentHouseReviewPresentation({surface,milestone,onHome}:{surface:"STATION"|"TV";milestone:"M1A"|"M1B";onHome:()=>void}){
 return surface==="TV"?<main data-tos-system className="pap2768-tv-only" aria-label="TV House Ambient · dữ liệu mô phỏng"><StudentHouseDressingReview state={defaultTvState} viewerAllowed/><small className="pap2768-tv-marker">{milestone} · Mô phỏng độc lập · TV chỉ trình chiếu</small></main>:<StationPreview milestone={milestone} onHome={onHome}/>;
}
