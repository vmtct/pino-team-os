"use client";
/** PAP-2942: reverse link uses the same admitted Bill schema and native TDD Drawer.
 * Existing authorized issued-Draft coverage only; unsupported independent Sale stays unavailable. */
import {useEffect,useRef,useState} from "react";
import {useBoCenterSelection} from "../components/registration/BoCenterSelection";
import {createBoTddAdapter,type AuthenticatedSurfaceAdapter} from "@/lib/workspace-adapters";
import {TddRegistry} from "@/lib/workspace-schema";
import {TddDrawer} from "@/app/components/workspace-renderer/Record";
import {billDefinition,type billFields,type BillRow} from "./schema";
import {createIssuedBillSource,type BillRelations} from "./issued-bill-provider";
import {useBillRelationDrawer} from "./BillRelationWorkspace";
type F=typeof billFields;
type Bound={key:string;adapter:AuthenticatedSurfaceAdapter<F>;row:BillRow;lookup:(id:string,detail?:boolean)=>BillRelations|undefined};
function ReverseBillDrawer({current,onClose,onDetail}:{current:Bound;onClose:()=>void;onDetail:()=>void}){
 const {render,overlay,relatedOpen}=useBillRelationDrawer(current.adapter,current.lookup);
 return <>{!relatedOpen?<TddDrawer registry={current.adapter.registry} schema={current.adapter.schema} context={current.adapter.context} record={current.row} renderReadOnlyProperty={render} onClose={onClose} onDetail={onDetail}/>:null}{overlay}</>;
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
 return <>{current?<button type="button" className="link-btn" style={{color:"var(--bo-color-primary,#6754be)",textDecoration:"underline",background:"none",border:0,padding:0,textAlign:"left",cursor:"pointer"}} onClick={()=>{openRequest.current?.abort();const ctl=new AbortController();openRequest.current=ctl;void current.adapter.detail(billId,ctl.signal).then(result=>{if(ctl.signal.aborted)return;if(result?.row.id===billId&&result.centerId===center){setState({...current,row:result.row});setOpen(true)}else {setState(null);setFailure(key)}}).catch(()=>{if(!ctl.signal.aborted){setState(null);setFailure(key)}})}}>{label} ↗</button>:<span>{label}{failure===key?" · Bill chưa khả dụng tại cơ sở này":""}</span>}
 {open&&current?<ReverseBillDrawer current={current} onClose={()=>setOpen(false)} onDetail={()=>{setOpen(false);window.location.assign("/bo/bills?"+new URLSearchParams({centerId:center,record:billId,view:"detail"}))}}/>:null}</>;
}
