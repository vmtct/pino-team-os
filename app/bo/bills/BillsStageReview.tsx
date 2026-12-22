"use client";
import {useEffect,useState,type ReactNode} from "react";
import {BoRegistrationWorkspace} from "../components/registration/BoRegistrationWorkspace";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {useBoStagingUser} from "../components/registration/BoRuntimeBoundary";
import {BoBillsSurface,boBillWorkspaceSource} from "./BoBillsTdd";
import {billDefinition,billQuery,type billFields} from "./schema";
import {TddPreferencePolicy} from "@/app/components/workspace-renderer/Record";
import {createBoTddAdapter,type AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import type {SurfaceProvider} from "@/lib/workspace-adapters/contracts";
import {browserTddNavigation} from "@/lib/workspace-adapters/navigation";
import {TddRegistry} from "@/lib/workspace-schema";
import {loadBoBillTable} from "@/lib/bo-bill-table-client";
import {BILLS_REVIEW_ACTOR,REVIEW_SUB_ID,reviewHref,reviewLocation,reviewPermissions} from "./bills-review-admission";
import {reviewRows,reviewRelations,reviewTarget} from "./bills-review-fixture";
type F=typeof billFields;
export type BillsReviewProof={centerId:string;actorId:string;centerSource:"centers"|"workforce/planning/bootstrap"};
function exactLocation(path:string,centerId:string){
 return reviewLocation(path,new URL(window.location.href),centerId);
}
function reviewProvider(path:string,centerId:string):SurfaceProvider<F>{
 const proof=async(scope:Parameters<SurfaceProvider<F>["list"]>[1],fetcher:typeof fetch,signal:AbortSignal)=>{
  if(scope.surface!=="BO"||scope.centerId!==centerId||!exactLocation(path,centerId))throw Error("Bills review denied");
  await loadBoBillTable(centerId,fetcher,signal);
  signal.throwIfAborted();if(!exactLocation(path,centerId))throw Error("Bills review denied");
 };
 return {pagination:"local-ui",async list(_query,scope,fetcher,signal){await proof(scope,fetcher,signal);return {records:reviewRows.map(row=>({row,centerId:centerId,version:"1"})),total:reviewRows.length}},async detail(id,scope,fetcher,signal){await proof(scope,fetcher,signal);const row=reviewRows.find(x=>x.id===id);return row?{row,centerId:centerId,version:"1"}:null}};
}
export function BillsStageReview({proof,path,renderSubscription}:{proof:BillsReviewProof;path:"/bo/bills"|"/bo/subscriptions";renderSubscription?:(adapter:AuthenticatedSurfaceAdapter<F>)=>ReactNode}){
 const {centerId}=proof;
 const selection=useBoCenterSelection(),user=useBoStagingUser();
 const [state,setState]=useState<AuthenticatedSurfaceAdapter<F>|null>(null),[denied,setDenied]=useState(false);
 const centerOk=!!selection&&!selection.loading&&!selection.error&&selection.selected===centerId&&selection.source===proof.centerSource&&selection.centers.some(c=>c.id===centerId);
 useEffect(()=>{
  if(!centerOk||proof.actorId!==BILLS_REVIEW_ACTOR||!exactLocation(path,centerId))return;
  const ctl=new AbortController();let bound:AuthenticatedSurfaceAdapter<F>|undefined;
  void (async()=>{try{
   const adapter=await createBoTddAdapter({registry:new TddRegistry(),definition:billDefinition,provider:reviewProvider(path,centerId),centerId:centerId,centerSource:proof.centerSource},ctl.signal);
   bound=adapter;if(ctl.signal.aborted){adapter.dispose();return}
   if(adapter.userId!==proof.actorId||!reviewPermissions.every(p=>adapter.context.authorize(p)))throw Error("Bills review denied");
   await adapter.list(billQuery,ctl.signal);ctl.signal.throwIfAborted();if(!exactLocation(path,centerId))throw Error("Bills review denied");
   setState(adapter);setDenied(false);
  }catch{if(!ctl.signal.aborted){setState(null);setDenied(true)}}})();
  return()=>{ctl.abort();bound?.dispose();setState(null)};
 },[centerId,centerOk,proof.actorId,proof.centerSource,path]);
 return <BoRegistrationWorkspace source={boBillWorkspaceSource} moduleKey={path==="/bo/bills"?"bills":"subscriptions"} currentUser={{displayName:user?.displayName??null}} content={<TddPreferencePolicy.Provider value="ephemeral">{!centerOk||denied?<p role="alert">Không thể xác minh phạm vi QA của Bills.</p>:!state?<p role="status">Đang kiểm tra quyền QA…</p>:<><p role="status">M1B · Dữ liệu mẫu, không ghi vào hệ thống · {path==="/bo/bills"?<a href={reviewHref(centerId,"/bo/subscriptions",REVIEW_SUB_ID)}>Xem Subscription mẫu</a>:<a href={reviewHref(centerId,"/bo/bills")}>Về Bills mẫu</a>}</p>{path==="/bo/bills"?<ReviewBills adapter={state}/>:renderSubscription?.(state)??<p role="alert">Subscription review unavailable.</p>}</>}</TddPreferencePolicy.Provider>}/>;
}
function ReviewBills({adapter}:{adapter:AuthenticatedSurfaceAdapter<F>}){const [navigation]=useState(()=>{const nav=browserTddNavigation("BO","bills",billQuery);const url=new URL(location.href),selected=nav.read();if(url.searchParams.get("view")==="detail"&&selected.recordId){url.searchParams.delete("view");history.replaceState(history.state,"",url.pathname+url.search);nav.change({...selected,kind:"detail"},true)}return nav});return <BoBillsSurface ready={{adapter,navigation,lookup:reviewRelations,reviewTarget}}/>}
