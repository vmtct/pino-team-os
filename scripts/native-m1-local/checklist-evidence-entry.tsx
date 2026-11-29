/** PAP-2439 / PAP-759: one local native Opening Evidence route family, one fixture per document. */
import {useState,useEffect} from "react";
import {recordFixtureBypass,type BypassClassContext} from "@/lib/pap2439-opening-bypass-fixture";
import {createBypassAuditView,BYPASS_DETAIL_SUBJECT,type BypassAuditSubject} from "@/lib/pap2439-opening-bypass-presentation";
import {createRoot} from "react-dom/client";
import {BoRegistrationWorkspace,type BoWorkspaceSource} from "@/app/bo/components/registration/BoRegistrationWorkspace";
import {BoLocalReviewCenter} from "@/app/bo/components/registration/BoCenterSelection";
import {OpeningEvidenceStageGate,openingModule} from "@/app/bo/opening-evidence/OpeningEvidenceStageGate";
import {OpeningEvidenceBypassDetail} from "@/app/bo/opening-evidence/OpeningEvidenceBypassDetail";
import OpeningEvidenceDetail from "@/app/bo/opening-evidence/[subjectType]/[receiptId]/OpeningEvidenceDetail";
import {CHECKLIST_CENTER,CHECKLIST_EVIDENCE,CHECKLIST_EVIDENCE_ROUTE,createOpeningEvidenceReview} from "@/app/bo/opening-evidence/checklist-local-review";
import school from "@/public/bo-authority-source/school-adapters.js";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import "@pino/design-system/bo-tokens.css";
import "@pino/design-system/components.css";
import "../../public/bo-authority-source/bo-scoped.css";
import "../../app/bo/design-system/foundation.css";
import "../../app/components/workspace-renderer/tdd-detail-layout.css";
import "../../app/components/workspace-renderer/tdd-table-geometry.css";
import "../../app/components/workspace-renderer/tdd-freeze.css";
const list="/bo/opening-evidence",bypassPath=list+"/class/"+BYPASS_DETAIL_SUBJECT;
function validate(){
 const url=new URL(location.href),q=url.searchParams,bypass=url.pathname===bypassPath,detail=url.pathname===CHECKLIST_EVIDENCE_ROUTE||bypass;
 if(!["http://desktop-isrdren:8800","http://desktop-isrdren.tail3ee007.ts.net:8800"].includes(url.origin)||self.origin!=="null"||url.hash||(bypass&&q.get("centerId")!==CHECKLIST_CENTER)||(!detail&&url.pathname!==list)||[...q.keys()].some(k=>!(detail?["centerId","tab"]:["centerId"]).includes(k)||q.getAll(k).length!==1)||(q.has("centerId")&&q.get("centerId")!==CHECKLIST_CENTER)||(q.has("tab")&&(q.get("centerId")!==CHECKLIST_CENTER||!(bypass?["overview","checklist","history"]:["overview","evidence","checklist","history"]).includes(q.get("tab")!))))throw Error("Local evidence review only");
 return url;
}
validate();
const review=createOpeningEvidenceReview();
// Distinct synthetic occurrence, deliberately not a submission receipt.
const bypassContext:BypassClassContext={centerId:CHECKLIST_CENTER,classId:review.receipt.context.classId,occurrenceId:"occurrence-02",actorId:"CHECKLIST-STAFF-MOCK",actorLabel:"Nhân viên mẫu"};
const bypassSubject:BypassAuditSubject={centerId:CHECKLIST_CENTER,classId:bypassContext.classId,occurrenceId:bypassContext.occurrenceId,subjectId:BYPASS_DETAIL_SUBJECT,subjectLabel:"Piano · Thứ hai (buổi chưa mở)",centerLabel:"Cần Thơ · Mẫu",workDate:"2026-11-30"};
const bypassView=createBypassAuditView(recordFixtureBypass([],bypassContext,bypassContext,{confirmed:true,eventId:"CHECKLIST-BYPASS-EVENT-002",occurredAt:"2026-11-30T12:00:00.000Z"},null),bypassSubject,null)??undefined;
const source:BoWorkspaceSource={ephemeral:true,readOnly:true,modules:{...school.modules,"opening-evidence":openingModule},routeForModule:key=>key==="opening-evidence"?list:"#unavailable-local-module",scopeLabel:()=>"",load:async()=>{throw Error("No live transport");}};
function Preview(){
 const [url,setUrl]=useState(validate);
 useEffect(()=>{const change=()=>setUrl(validate());window.addEventListener("popstate",change);return()=>window.removeEventListener("popstate",change)},[]);
 return <TddPreferencePolicy.Provider value="ephemeral"><BoLocalReviewCenter center={{id:CHECKLIST_CENTER,displayName:"Cần Thơ · Mẫu"}}><BoRegistrationWorkspace source={source} moduleKey="opening-evidence" currentUser={{displayName:"M1 · Dữ liệu mẫu"}} content={<><p role="status">M1 · Dữ liệu mô phỏng, không ghi hệ thống.</p>{url.pathname===list?<OpeningEvidenceStageGate localReview={review} localBypass={bypassView}/>:url.pathname===bypassPath&&bypassView?<OpeningEvidenceBypassDetail view={bypassView} centerId={url.searchParams.get("centerId")!} subjectId={BYPASS_DETAIL_SUBJECT} activeTab={url.searchParams.get("tab")??undefined}/>:<OpeningEvidenceDetail subjectType="CLASS" receiptId={CHECKLIST_EVIDENCE} activeTab={url.searchParams.get("tab")??undefined} localReview={review}/>}</>}/></BoLocalReviewCenter></TddPreferencePolicy.Provider>;
}
createRoot(document.getElementById("root")!).render(<Preview/>);
