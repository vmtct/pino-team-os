"use client";
import {useEffect,useState,useRef} from "react";
import {BoFullDetail} from "../components/registration/BoFullDetail";
import {subscriptionModule} from "../components/registration/BoStudentSubscriptionRelation";
import {SubscriptionInformationPresentation,type SubscriptionInformationReady} from "./BoSubscriptionInformationTab";
import {BillsStageReview,type BillsReviewProof} from "../bills/BillsStageReview";
import type {billFields,BillRow} from "../bills/schema";
import {useBillRelationDrawer} from "../bills/BillRelationWorkspace";
import {TddDrawer} from "@/app/components/workspace-renderer/Record";
import type {AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import {reviewHref} from "../bills/bills-review-admission";
import {reviewRelations,reviewTarget,reviewSummary,reviewStudent,reviewSubscription,reviewSubRecord} from "../bills/bills-review-fixture";
type F=typeof billFields;
const ready:SubscriptionInformationReady={state:"ready",subscription:reviewSubscription,plans:{value:[],error:null},catalog:{value:{paths:[{id:reviewSubscription.pathProgramId,displayName:"Mỹ thuật"}],classes:[]},error:null},enrollments:{value:[],error:null},bill:{value:reviewSummary,error:null},hasBillReference:true};
function ReviewSubscription({adapter,centerId}:{centerId:string;adapter:AuthenticatedSurfaceAdapter<F>}){
 const [bill,setBill]=useState<BillRow|null>(null),[error,setError]=useState("");const request=useRef<AbortController|null>(null);
 const {render,overlay,relatedOpen}=useBillRelationDrawer(adapter,reviewRelations,undefined,reviewTarget);
 useEffect(()=>()=>request.current?.abort(),[]);
 const open=()=>{request.current?.abort();const ctl=new AbortController();request.current=ctl;void adapter.detail(reviewSummary.bill.id,ctl.signal).then(result=>{if(!ctl.signal.aborted&&result?.row.id===reviewSummary.bill.id&&result.centerId===centerId)setBill(result.row)}).catch(()=>{if(!ctl.signal.aborted)setError("Không thể xác minh Bill mẫu.")})};
 return <><BoFullDetail module={subscriptionModule} moduleKey="subscriptions" record={reviewSubRecord} reviewOnly onBack={()=>location.assign(reviewHref(centerId,"/bo/bills"))} mobileMenu={null} subscriptionReview={<SubscriptionInformationPresentation load={ready} studentName={reviewStudent.name} onRefresh={()=>location.reload()} renderBillItemLink={(b,item)=>b.bill.id===reviewSummary.bill.id&&item.id===reviewSummary.items[0]!.id?<button type="button" className="link-btn" onClick={open}>{item.descriptionSnapshot} · BILL-MẪU-001 ↗</button>:item.descriptionSnapshot}/>}/>{error?<p role="alert">{error}</p>:null}{bill&&!relatedOpen?<TddDrawer registry={adapter.registry} schema={adapter.schema} context={adapter.context} record={bill} renderReadOnlyProperty={render} onClose={()=>setBill(null)} onDetail={()=>location.assign(reviewHref(centerId,"/bo/bills",bill.id,true))}/>:null}{overlay}</>;
}

export function BillsSubscriptionStageReview({proof}:{proof:BillsReviewProof}){
 return <BillsStageReview path="/bo/subscriptions" proof={proof} renderSubscription={adapter=><ReviewSubscription centerId={proof.centerId} adapter={adapter}/>}/>;
}
