"use client";
import {useEffect,useState,useRef} from "react";
import {BoRegistrationWorkspace} from "../components/registration/BoRegistrationWorkspace";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {useBoStagingUser} from "../components/registration/BoRuntimeBoundary";
import {BoFullDetail} from "../components/registration/BoFullDetail";
import {subscriptionModule} from "../components/registration/BoStudentSubscriptionRelation";
import {SubscriptionInformationPresentation,type SubscriptionInformationReady} from "../subscriptions/BoSubscriptionInformationTab";
import {BoBillsSurface,boBillWorkspaceSource} from "./BoBillsTdd";
import {billDefinition,billQuery,type billFields,type BillRow} from "./schema";
import {useBillRelationDrawer} from "./BillRelationWorkspace";
import {TddDrawer,TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {createBoTddAdapter,type AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import type {SurfaceProvider} from "@/lib/workspace-adapters/contracts";
import {browserTddNavigation} from "@/lib/workspace-adapters/navigation";
import {TddRegistry} from "@/lib/workspace-schema";
import {loadBoBillTable} from "@/lib/bo-bill-table-client";
import {BILLS_REVIEW_ACTOR,BILLS_REVIEW_CENTER,REVIEW_SUB_ID,reviewHref,reviewRoute,reviewPermissions,type ReviewQuery} from "./bills-review-admission";
import {reviewRows,reviewRelations,reviewTarget,reviewSummary,reviewStudent,reviewSubscription,reviewSubRecord} from "./bills-review-fixture";
type F=typeof billFields;
type Proof={actorId:string;centerSource:"centers"|"workforce/planning/bootstrap"};
function exactLocation(path:string){
 const u=new URL(window.location.href),q:Record<string,string|string[]>={};
 for(const k of u.searchParams.keys())q[k]=u.searchParams.getAll(k).length===1?u.searchParams.get(k)!:u.searchParams.getAll(k);
 return !u.hash&&u.pathname===path&&reviewRoute(path,u.host,q as ReviewQuery,{APP_ENV:"staging",PAP2942_BILLS_M1_REVIEW:"enabled"});
}
function reviewProvider(path:string):SurfaceProvider<F>{
 const proof=async(scope:Parameters<SurfaceProvider<F>["list"]>[1],fetcher:typeof fetch,signal:AbortSignal)=>{
  if(scope.surface!=="BO"||scope.centerId!==BILLS_REVIEW_CENTER||!exactLocation(path))throw Error("Bills review denied");
  await loadBoBillTable(BILLS_REVIEW_CENTER,fetcher,signal);
  signal.throwIfAborted();if(!exactLocation(path))throw Error("Bills review denied");
 };
 return {pagination:"local-ui",async list(_query,scope,fetcher,signal){await proof(scope,fetcher,signal);return {records:reviewRows.map(row=>({row,centerId:BILLS_REVIEW_CENTER,version:"1"})),total:reviewRows.length}},async detail(id,scope,fetcher,signal){await proof(scope,fetcher,signal);const row=reviewRows.find(x=>x.id===id);return row?{row,centerId:BILLS_REVIEW_CENTER,version:"1"}:null}};
}
const ready:SubscriptionInformationReady={state:"ready",subscription:reviewSubscription,plans:{value:[],error:null},catalog:{value:{paths:[{id:reviewSubscription.pathProgramId,displayName:"Mỹ thuật"}],classes:[]},error:null},enrollments:{value:[],error:null},bill:{value:reviewSummary,error:null},hasBillReference:true};
function ReviewSubscription({adapter}:{adapter:AuthenticatedSurfaceAdapter<F>}){
 const [bill,setBill]=useState<BillRow|null>(null),[error,setError]=useState("");const request=useRef<AbortController|null>(null);
 const {render,overlay,relatedOpen}=useBillRelationDrawer(adapter,reviewRelations,undefined,reviewTarget);
 useEffect(()=>()=>request.current?.abort(),[]);
 const open=()=>{request.current?.abort();const ctl=new AbortController();request.current=ctl;void adapter.detail(reviewSummary.bill.id,ctl.signal).then(result=>{if(!ctl.signal.aborted&&result?.row.id===reviewSummary.bill.id&&result.centerId===BILLS_REVIEW_CENTER)setBill(result.row)}).catch(()=>{if(!ctl.signal.aborted)setError("Không thể xác minh Bill mẫu.")})};
 return <><BoFullDetail module={subscriptionModule} moduleKey="subscriptions" record={reviewSubRecord} reviewOnly onBack={()=>location.assign(reviewHref("/bo/bills"))} mobileMenu={null} subscriptionReview={<SubscriptionInformationPresentation load={ready} studentName={reviewStudent.name} onRefresh={()=>location.reload()} renderBillItemLink={(b,item)=>b.bill.id===reviewSummary.bill.id&&item.id===reviewSummary.items[0]!.id?<button type="button" className="link-btn" onClick={open}>{item.descriptionSnapshot} · BILL-MẪU-001 ↗</button>:item.descriptionSnapshot}/>}/>{error?<p role="alert">{error}</p>:null}{bill&&!relatedOpen?<TddDrawer registry={adapter.registry} schema={adapter.schema} context={adapter.context} record={bill} renderReadOnlyProperty={render} onClose={()=>setBill(null)} onDetail={()=>location.assign(reviewHref("/bo/bills",bill.id,true))}/>:null}{overlay}</>;
}
export function BillsStageReview({proof,path}:{proof:Proof;path:"/bo/bills"|"/bo/subscriptions"}){
 const selection=useBoCenterSelection(),user=useBoStagingUser();
 const [state,setState]=useState<AuthenticatedSurfaceAdapter<F>|null>(null),[denied,setDenied]=useState(false);
 const centerOk=!!selection&&!selection.loading&&!selection.error&&selection.selected===BILLS_REVIEW_CENTER&&selection.source===proof.centerSource&&selection.centers.some(c=>c.id===BILLS_REVIEW_CENTER);
 useEffect(()=>{
  if(!centerOk||proof.actorId!==BILLS_REVIEW_ACTOR||!exactLocation(path))return;
  const ctl=new AbortController();let bound:AuthenticatedSurfaceAdapter<F>|undefined;
  void (async()=>{try{
   const adapter=await createBoTddAdapter({registry:new TddRegistry(),definition:billDefinition,provider:reviewProvider(path),centerId:BILLS_REVIEW_CENTER,centerSource:proof.centerSource},ctl.signal);
   bound=adapter;if(ctl.signal.aborted){adapter.dispose();return}
   if(adapter.userId!==proof.actorId||!reviewPermissions.every(p=>adapter.context.authorize(p)))throw Error("Bills review denied");
   await adapter.list(billQuery,ctl.signal);ctl.signal.throwIfAborted();if(!exactLocation(path))throw Error("Bills review denied");
   setState(adapter);setDenied(false);
  }catch{if(!ctl.signal.aborted){setState(null);setDenied(true)}}})();
  return()=>{ctl.abort();bound?.dispose();setState(null)};
 },[centerOk,proof.actorId,proof.centerSource,path]);
 return <BoRegistrationWorkspace source={boBillWorkspaceSource} moduleKey={path==="/bo/bills"?"bills":"subscriptions"} currentUser={{displayName:user?.displayName??null}} content={<TddPreferencePolicy.Provider value="ephemeral">{!centerOk||denied?<p role="alert">Không thể xác minh phạm vi QA của Bills.</p>:!state?<p role="status">Đang kiểm tra quyền QA…</p>:<><p role="status">M1B · Dữ liệu mẫu, không ghi vào hệ thống · {path==="/bo/bills"?<a href={reviewHref("/bo/subscriptions",REVIEW_SUB_ID)}>Xem Subscription mẫu</a>:<a href={reviewHref("/bo/bills")}>Về Bills mẫu</a>}</p>{path==="/bo/bills"?<ReviewBills adapter={state}/>:<ReviewSubscription adapter={state}/>}</>}</TddPreferencePolicy.Provider>}/>;
}
function ReviewBills({adapter}:{adapter:AuthenticatedSurfaceAdapter<F>}){const [navigation]=useState(()=>{const nav=browserTddNavigation("BO","bills",billQuery);const url=new URL(location.href),selected=nav.read();if(url.searchParams.get("view")==="detail"&&selected.recordId){url.searchParams.delete("view");history.replaceState(history.state,"",url.pathname+url.search);nav.change({...selected,kind:"detail"},true)}return nav});return <BoBillsSurface ready={{adapter,navigation,lookup:reviewRelations,reviewTarget}}/>}
