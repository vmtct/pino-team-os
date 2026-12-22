"use client";
/** PAP-2942: reverse link uses the same admitted Bill schema and native TDD Drawer.
 * Native Subscription detail resolves only proven issued items for the selected Center. */
import {useEffect,useRef,useState} from "react";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {createBoTddAdapter,type AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import {TddRegistry} from "@/lib/workspace-schema";
import {TddDrawer} from "@/app/components/workspace-renderer/Record";
import {billDefinition,type billFields,type BillRow} from "./schema";
import {parseSubscriptionBillRelation,subscriptionBillsRoot} from "@/lib/bo-issued-bill-contract";
import {readIssued,createIssuedBillSource,type BillRelations} from "./issued-bill-provider";
import {useBillRelationDrawer} from "./BillRelationWorkspace";
type F=typeof billFields;
type Bound={key:string;adapter:AuthenticatedSurfaceAdapter<F>;row:BillRow;lookup:(id:string,detail?:boolean)=>BillRelations|undefined};
function ReverseBillDrawer({current,onClose,onDetail}:{current:Bound;onClose:()=>void;onDetail:()=>void}){
 const {render,overlay,relatedOpen}=useBillRelationDrawer(current.adapter,current.lookup);
 return <>{!relatedOpen?<TddDrawer detailLabel="Chi tiết" registry={current.adapter.registry} schema={current.adapter.schema} context={current.adapter.context} record={current.row} renderReadOnlyProperty={render} onClose={onClose} onDetail={onDetail}/>:null}{overlay}</>;
}
const idPattern=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
export function BoBillReverseLink({billId,itemId,subscriptionId,label}:{billId:string;itemId:string;subscriptionId:string;label:string}){
 const selection=useBoCenterSelection();
 const center=selection&&!selection.loading&&!selection.error&&selection.centers.some(c=>c.id===selection.selected)?selection.selected:"";
 const source=selection?.source,centerLabel=selection?.centers.find(c=>c.id===center)?.displayName;
 const key=center+":"+billId+":"+itemId+":"+subscriptionId;
 const openRequest=useRef<AbortController|null>(null);
 const [state,setState]=useState<Bound|null>(null),[open,setOpen]=useState(false),[failure,setFailure]=useState("");
 useEffect(()=>{
  openRequest.current?.abort();setState(null);setOpen(false);setFailure("");
  if(!center||!source||!idPattern.test(billId)||!idPattern.test(itemId)||!idPattern.test(subscriptionId))return;
  const c=new AbortController();let bound:AuthenticatedSurfaceAdapter<F>|undefined;
  void (async()=>{
   try{
    const billSource=createIssuedBillSource({itemId,subscriptionId},centerLabel);
    const adapter=await createBoTddAdapter({registry:new TddRegistry(),definition:billDefinition,provider:billSource.provider,centerId:center,centerSource:source},c.signal);
    bound=adapter;if(c.signal.aborted){adapter.dispose();return;}
    const result=await adapter.detail(billId,c.signal);
    if(!result||result.row.id!==billId||result.centerId!==center){if(!c.signal.aborted)setFailure(key);return;}
    if(!c.signal.aborted)setState({key,adapter,row:result.row,lookup:billSource.lookup});
   }catch{if(!c.signal.aborted)setFailure(key);}
  })();
  return()=>{c.abort();openRequest.current?.abort();bound?.dispose()};
 },[key,center,source,centerLabel,billId,itemId,subscriptionId]);
 const current=state?.key===key?state:null;
 return <>{current?<a href="#linked-bill-drawer" aria-controls="linked-bill-drawer" onClick={e=>{e.preventDefault();openRequest.current?.abort();const ctl=new AbortController();openRequest.current=ctl;void current.adapter.detail(billId,ctl.signal).then(result=>{if(ctl.signal.aborted)return;if(result?.row.id===billId&&result.centerId===center){setState({...current,row:result.row});setOpen(true)}else {setState(null);setFailure(key)}}).catch(()=>{if(!ctl.signal.aborted){setState(null);setFailure(key)}})}}>{label} ↗</a>:<span>{label}{failure===key?" · Bill chưa khả dụng tại cơ sở này":""}</span>}
 {open&&current?<div id="linked-bill-drawer"><ReverseBillDrawer current={current} onClose={()=>setOpen(false)} onDetail={()=>{setOpen(false);window.location.assign("/bo/bills?"+new URLSearchParams({centerId:center,record:billId,view:"detail"}))}}/></div>:null}</>;
}

export function SubscriptionBillItems({centerId,subscriptionId}:{centerId:string;subscriptionId:string}){
 const selection=useBoCenterSelection();
 const allowed=selection&&!selection.loading&&!selection.error&&selection.selected===centerId&&selection.centers.some(c=>c.id===centerId);
 return allowed?<BoundBillItems key={centerId+":"+subscriptionId} centerId={centerId} subscriptionId={subscriptionId}/>:null;
}
function BoundBillItems({centerId,subscriptionId}:{centerId:string;subscriptionId:string}){
 const [data,setData]=useState<ReturnType<typeof parseSubscriptionBillRelation>|null>(null);
 const [selected,setSelected]=useState("");
 useEffect(()=>{

  if(!idPattern.test(subscriptionId)||!idPattern.test(centerId))return;
  const ctl=new AbortController();
  const path=subscriptionBillsRoot+"/center/"+centerId+"/subscription/"+subscriptionId;
  void readIssued(path,centerId,fetch,ctl.signal).then(raw=>{
   const result=parseSubscriptionBillRelation(raw,centerId,subscriptionId);
   if(!ctl.signal.aborted)setData(result);
  }).catch(()=>{if(!ctl.signal.aborted)setData(null)});
  return ()=>ctl.abort();
 },[centerId,subscriptionId]);
 if(data?.scopeCenterId!==centerId||data.subscriptionId!==subscriptionId||!data.items.length)return null;
 return <section aria-label="BillItem">{data.items.map(item=>{
  const label=item.descriptionSnapshot+" · "+item.netItemAmountMinor.toLocaleString("vi-VN")+" ₫";
  return <div className="v24-prop-item" key={item.itemId}>
   <div className="v24-prop-key">BillItem</div>
   <div className="v24-prop-value readonly">{data.items.length===1||selected===item.itemId?
    <BoBillReverseLink billId={item.billId} itemId={item.itemId} subscriptionId={subscriptionId} label={label}/>:
    <button type="button" className="typed-cell" onClick={()=>setSelected(item.itemId)}>{label}</button>}</div>
  </div>;
 })}</section>;
}