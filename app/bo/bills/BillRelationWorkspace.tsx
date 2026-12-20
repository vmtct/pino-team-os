"use client";
import {BoFullDetail} from "../components/registration/BoFullDetail";
import {useEffect,useRef,useState} from "react";
import type {AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import type {AdapterNavigation,AdapterLocation} from "@/lib/workspace-adapters/navigation";
import type {BoRecord,BoField} from "@/lib/bo-registration";
import {BoQuickView} from "../components/registration/BoQuickView";
import {subscriptionModule} from "../components/registration/BoStudentSubscriptionRelation";
import {readStudentRelationLifecycle} from "@/lib/bo-student-center-api";
import {studentSubscriptionRows} from "@/lib/bo-student-subscription-rows";
import {parentDirectoryProvider} from "../parents/provider";
import type {billFields} from "./schema";
import type {BillRelation,BillRelations} from "./issued-bill-provider";
import {unifiedBoWorkspaceSource} from "../architecture/bo-unified-workspace-source";
type F=typeof billFields;
export type ReviewTargetResolver=(target:BillRelation)=>BoRecord|undefined;
type Ready={adapter:AuthenticatedSurfaceAdapter<F>;navigation:AdapterNavigation<F>;lookup?:(id:string,detail?:boolean)=>BillRelations|undefined;reviewTarget?:ReviewTargetResolver};
const permission={parent:"identity.parent_directory.view",student:"student.profile.view",subscription:"membership.subscription.view"} as const;
export function useBillRelationDrawer(adapter:AuthenticatedSurfaceAdapter<F>,lookup:Ready["lookup"],navigation?:AdapterNavigation<F>,reviewTarget?:ReviewTargetResolver){
 const [preview,setPreview]=useState(false);
 const [relation,setRelation]=useState<{record:BoRecord;kind:BillRelation["kind"];origin?:AdapterLocation<F>}|null>(null),[error,setError]=useState("");
 const request=useRef<AbortController|null>(null);
 useEffect(()=>()=>request.current?.abort(),[]);
 const allowed=(target:BillRelation)=>adapter.context.authorize(permission[target.kind])&&(target.kind!=="subscription"||adapter.context.authorize("student.profile.view"));
 async function open(billId:string,target:BillRelation){
  request.current?.abort();const ctl=new AbortController();request.current=ctl;setError("");const origin=navigation?.read();
  try{
   if(adapter.scope.surface!=="BO"||!allowed(target))throw Error("Không đủ quyền xem quan hệ.");
   const source=await adapter.detail(billId,ctl.signal);
   const fresh=lookup?.(billId,true);
   if(!source||!fresh||!Object.values(fresh).flat().some(x=>x.target?.kind===target.kind&&x.target.id===target.id&&x.target.studentId===target.studentId)||!allowed(target))throw Error("Quan hệ không còn khả dụng.");
   let record:BoRecord|undefined;
   if(reviewTarget){record=reviewTarget(target);} else if(target.kind==="parent"){
    const result=await parentDirectoryProvider().detail(target.id,adapter.scope,fetch,ctl.signal);
    if(result?.row.id===target.id&&result.centerId===adapter.scope.centerId)record=result.row as BoRecord;
   }else{
    const studentId=target.kind==="student"?target.id:target.studentId;
    if(!studentId)throw Error("Không có học viên liên kết.");
    const data=await readStudentRelationLifecycle(studentId,adapter.scope.centerId,ctl.signal);
    record=target.kind==="subscription"?studentSubscriptionRows(data,studentId).find(x=>x.id===target.id):{id:data.student.id,name:data.student.displayName,status:data.student.status,birthYear:data.student.birthYear,paths:data.student.activePaths.map(p=>p.displayName).join(", "),houseMember:data.student.houseMember};
   }
   ctl.signal.throwIfAborted();if(!record||record.id!==target.id)throw Error("Không tìm thấy bản ghi liên kết.");
   if(JSON.stringify(navigation?.read())!==JSON.stringify(origin))return;if(origin?.kind==="drawer")navigation?.change({kind:"table",tab:"overview",query:origin.query},true);
   setRelation({record,kind:target.kind,origin});
  }catch(e){if(!ctl.signal.aborted)setError(e instanceof Error?e.message:"Không thể mở bản ghi liên kết.");}
 }
 const render=(row:BoRecord,field:BoField)=>{
  if(!lookup||!["parent","students","lines"].includes(field.key))return undefined;
  const cells=lookup(row.id,row.lines!=="Mở chi tiết để xem Subscriptions.")?.[field.key as keyof BillRelations];
  if(!cells?.length||!cells.some(c=>c.target&&allowed(c.target)))return undefined;
  return <span>{cells.map((c,i)=><span key={(c.target?.id??"text")+":"+i}>{i?", ":""}{c.target&&allowed(c.target)?<a href="#bill-relation-drawer" aria-controls="bill-relation-drawer" onClick={e=>{e.preventDefault();e.stopPropagation();void open(row.id,c.target!)}}>{c.label} ↗</a>:c.label}</span>)}</span>;
 };
 if(adapter.mutation)throw Error("Bill workspace cannot admit mutation");
 function openRelatedDetail(){
  if(!relation || reviewTarget || adapter.scope.surface!=="BO" || !adapter.scope.centerId || !adapter.context.authorize(permission[relation.kind]))return;
  const {kind,record}=relation;
  if(kind==="subscription"&&!adapter.context.authorize("student.profile.view"))return;
  const query=new URLSearchParams();
  if(kind!=="parent")query.set("module",kind==="student"?"students":"subscriptions");
  query.set("centerId",adapter.scope.centerId);
  query.set("record",record.id);
  if(kind==="student")query.set("surface","detail");
  window.location.assign((kind==="parent"?"/bo/parents?":"/bo?")+query.toString());
 }
 const overlay=<>{error?<p role="alert">{error}</p>:null}{relation&&preview&&reviewTarget?<dialog aria-label="Chi tiết" ref={el=>{if(el&&!el.open)el.showModal()}} onCancel={()=>setPreview(false)}>
  <BoFullDetail reviewOnly mobileMenu={null} moduleKey={relation.kind==="parent"?"parents":relation.kind==="student"?"students":"subscriptions"}
    module={relation.kind==="parent"?unifiedBoWorkspaceSource.modules.parents:relation.kind==="student"?unifiedBoWorkspaceSource.modules.students:subscriptionModule}
    record={relation.record} onBack={()=>setPreview(false)}/>
 </dialog>:relation?<div id="bill-relation-drawer"><BoQuickView module={relation.kind==="parent"?unifiedBoWorkspaceSource.modules.parents:relation.kind==="student"?unifiedBoWorkspaceSource.modules.students:subscriptionModule} record={relation.record} hideDetailAction extraSection={<button type="button" className="primary-btn" onClick={reviewTarget?()=>setPreview(true):openRelatedDetail}>Chi tiết</button>} onClose={()=>{setRelation(null);if(relation.origin?.kind==="drawer")navigation?.change(relation.origin,true)}}/></div>:null}</>;
 return {render,overlay,relatedOpen:!!relation};
}
