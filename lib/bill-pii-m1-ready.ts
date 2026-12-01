/** PAP-2477: identical local synthetic Bill adapter; optional authenticated stage read attestation. */
import {TddRegistry,type ApprovalVerifier,type AuthorizationContext,type FieldSchema,type ModuleRow,type TableQuery} from "@/lib/workspace-schema";
import type {AuthenticatedSurfaceAdapter,SurfaceDefinition,SurfaceScope} from "@/lib/workspace-adapters/contracts";
import type {AdapterLocation,AdapterNavigation} from "@/lib/workspace-adapters/navigation";
import {BILL_PII_MOCK_CENTER} from "./bill-pii-m1-fixture";
export type BillStageReadProof={scope:SurfaceScope;userId:string;authorize:(permission:string)=>boolean;verifyRead:(signal:AbortSignal)=>Promise<void>};
export function makeReady<F extends readonly FieldSchema[]>(definition:SurfaceDefinition<F>,query:TableQuery<F>,row:ModuleRow<F>,verify?:ApprovalVerifier,proof?:BillStageReadProof){
 const registry=new TddRegistry(verify);
 const scope:SurfaceScope=proof?.scope??(definition.surface==="HO"?{surface:"HO"}:{surface:"BO",centerId:BILL_PII_MOCK_CENTER});
 if(scope.surface!==definition.surface||proof&&!proof.authorize(definition.capabilities.read))throw Error("Synthetic Bill scope denied");
 const context:AuthorizationContext=Object.freeze({...scope,authorize:(p:string)=>p===definition.capabilities.read&&(!proof||proof.authorize(p))});
 const check=async(signal:AbortSignal)=>{signal.throwIfAborted();await proof?.verifyRead(signal);signal.throwIfAborted();if(!context.authorize(definition.capabilities.read))throw Error("Synthetic Bill read denied");};
 const schema=registry.register({...definition,data:{
  id:"pap2477-isolated-bill",
  async list(_q,c,signal){if(c!==context)throw Error("Synthetic scope mismatch");await check(signal);return {rows:[row],total:1};},
  async detail(id,c,signal){if(c!==context||id!==row.id)return null;await check(signal);return row;}
 }});
 const adapter:AuthenticatedSurfaceAdapter<F>={registry,schema,context,scope,userId:proof?.userId??"BILL-PII-MOCK-REVIEWER",get capabilities(){return {read:context.authorize(definition.capabilities.read),edit:false,create:false,delete:false,reveal:false,audit:false} as const;},
  async list(_q,signal){await check(signal);return {rows:[row],total:1,versions:{[row.id]:"1"}};},
  async detail(id,signal){await check(signal);return id===row.id?{row,...(scope.surface==="BO"?{centerId:scope.centerId}:{}),version:"1"}:null;},
  async views(signal){await check(signal);return {unavailable:[]};},
  subject:id=>({type:"bill",id}),
  async history(subject,signal){await check(signal);return subject.id===row.id&&subject.type==="bill"?{status:"unavailable",reason:"Chưa có lịch sử mẫu."}:{status:"denied"};},
  dispose:()=>{}
 };
 let state:AdapterLocation<F>=new URLSearchParams(location.search).get("record")===row.id?{kind:"drawer",recordId:row.id,tab:"overview",query}:{kind:"table",tab:"overview",query};
 const listeners=new Set<()=>void>();let focus:HTMLElement|null=null;
 const navigation:AdapterNavigation<F>={
  read:()=>state,change(next){if(next.kind!=="table"&&next.recordId!==row.id)throw Error("Invalid synthetic record");state=next;for(const notify of listeners)notify();},
  subscribe(listener){listeners.add(listener);return ()=>{listeners.delete(listener);};},
  capture(){focus=document.activeElement instanceof HTMLElement?document.activeElement:null;},
  restore(){requestAnimationFrame(()=>{if(focus?.isConnected)focus.focus({preventScroll:true});});}
 };
 return {adapter,navigation};
}
