/** PAP-2942 / PAP-2806: Center-bound issued ledger, including independent Sales. */
import {billFields,projectBillTable,projectBill} from "./schema";
import {createBillsApi} from "@/lib/bo-bills-api";
import {issuedBillRoot,subscriptionBillsRoot,issuedBillTarget,parseIssuedBillPage,parseIssuedBillRow,parseSubscriptionBillRelation,type IssuedBillRow} from "@/lib/bo-issued-bill-contract";
import type {SurfaceProvider} from "@/lib/workspace-adapters/contracts";
import type {BillTableItem} from "@/lib/bo-bill-table-contract";
import type {BoBillSummary} from "@/lib/bo-model";
import {BoApiError} from "@/lib/bo-api-error";
import {parseBillLinkedIdentity,billLinkedLabel,type BillLinkedDisplay} from "@/lib/bill-table-presentation";
type F=typeof billFields;
export type BillRelation={kind:"parent"|"student"|"subscription";id:string;label:string;studentId?:string};
export type BillRelationCell={label:string;target?:BillRelation};
export type BillRelations=Record<"parent"|"students"|"lines",readonly BillRelationCell[]>;
export type BillItemProof={itemId:string;subscriptionId:string};
export function issuedBillRows(rows:readonly BillTableItem[]){
 return rows.filter((row):row is BillTableItem & {billId:string}=>row.status!=="DRAFT"&&typeof row.billId==="string");
}
const linked=(kind:"parent"|"student",id:string,display:BillLinkedDisplay):BillRelationCell=>({label:billLinkedLabel(display),...(display.state==="AVAILABLE"?{target:{kind,id,label:display.label}}:{})});
export async function readIssued(path:string,center:string,fetcher:typeof fetch,signal:AbortSignal,params=new URLSearchParams()){
 if(issuedBillTarget(path)?.centerId!==center)throw new BoApiError(400,"Invalid Bill scope",null);
 params.set("centerId",center);
 signal.throwIfAborted();
 const res=await fetcher(path+"?"+params,{method:"GET",credentials:"same-origin",redirect:"error",cache:"no-store",signal});
 if(res.status!==200)throw new BoApiError(res.status,"Không thể tải Bill.",null);
 const payload=await res.json() as {data?:unknown};
 signal.throwIfAborted();
 return payload.data;
}
export async function loadIssuedLedger(center:string,fetcher:typeof fetch,signal:AbortSignal){
 const rows:IssuedBillRow[]=[],seen=new Set<string>();
 const params=new URLSearchParams({limit:"100"});
 for(;;){
  const page=parseIssuedBillPage(await readIssued(issuedBillRoot+"/center/"+center,center,fetcher,signal,params),center,100);
  for(const row of page.items){
   const prev=rows.at(-1);
   if(seen.has(row.billId)||(prev&&(prev.createdAt<row.createdAt||(prev.createdAt===row.createdAt&&prev.billId<=row.billId))))throw new BoApiError(409,"Danh sách Bill đã thay đổi.",null);
   seen.add(row.billId);rows.push(row);
  }
  if(!page.nextCursor)return rows;
  params.set("after",page.nextCursor);
 }
}
function listRelations(row:IssuedBillRow):BillRelations{return {parent:[linked("parent",row.payerParentUserId,row.payerDisplay)],students:row.students.map(s=>linked("student",s.studentProfileId,s.display)),lines:[]};}
export function createIssuedBillSource(expected?:BillItemProof,centerLabel?:string){
 const relations=new Map<string,BillRelations>();
 const detailRelations=new Map<string,BillRelations>();
 const aliases=new Map<string,string>();
 const provider:SurfaceProvider<F>={
 pagination:"local-ui",
 async list(_query,scope,fetcher,signal){
  if(scope.surface!=="BO")throw Error("Center required");
  const rows=await loadIssuedLedger(scope.centerId,fetcher,signal);signal.throwIfAborted();
  relations.clear();aliases.clear();for(const row of rows){relations.set(row.billId,listRelations(row));if(row.draftId)aliases.set(row.draftId,row.billId);}
  return {records:rows.map(row=>({row:{...projectBillTable(row),id:row.billId,center:centerLabel??null},centerId:scope.centerId,version:String(row.freshness.billVersion)})),total:rows.length};
 },
 async detail(billId,scope,fetcher,signal){
  if(scope.surface!=="BO")throw Error("Center required");
  const center=scope.centerId;
  detailRelations.delete(billId);
  const proof=parseIssuedBillRow(await readIssued(issuedBillRoot+"/center/"+center+"/bill/"+billId,center,fetcher,signal),center,billId);
  if(expected){
   const reverse=parseSubscriptionBillRelation(await readIssued(subscriptionBillsRoot+"/center/"+center+"/subscription/"+expected.subscriptionId,center,fetcher,signal),center,expected.subscriptionId);
   if(!reverse.items.some(i=>i.billId===billId&&i.itemId===expected.itemId))return null;
  }
  const draft=proof.draftId?await createBillsApi(fetcher).get(center,proof.draftId,signal):null;
  if(draft&&(draft.id!==proof.draftId||draft.centerId!==center||draft.issuedBillId!==billId||draft.payerParentUserId!==proof.payerParentUserId||draft.status==="DRAFT"||draft.version!==proof.freshness.draftVersion))throw new BoApiError(409,"Liên kết Bill không khớp.",null);
  const response=await fetcher("/api/bo/billing/bills/"+billId,{method:"GET",cache:"no-store",signal});
  if(!response.ok)throw new BoApiError(response.status,"Không thể tải sổ thanh toán Bill.",null);
  const summary=(await response.json()).data as (BoBillSummary&{linkedIdentity?:unknown})|undefined;
  signal.throwIfAborted();
  if(!summary||summary.bill?.id!==billId||summary.bill.payerParentUserId!==proof.payerParentUserId||!Array.isArray(summary.items)||!Array.isArray(summary.transactions)||summary.items.some(i=>i.billId!==billId))throw new BoApiError(502,"Dữ liệu Bill không hợp lệ.",null);
  if(expected&&summary.items.filter(i=>i.id===expected.itemId&&i.subscriptionId===expected.subscriptionId).length!==1)return null;
  if(summary.bill.version!==proof.freshness.billVersion||summary.netAmountMinor!==proof.netAmountMinor||summary.balanceMinor!==proof.balanceMinor||summary.collectedAmountMinor!==proof.collectedAmountMinor||summary.items.length!==proof.subscriptionLineCount)throw new BoApiError(409,"Bill đã thay đổi.",null);
  const identity=draft?parseBillLinkedIdentity(summary.linkedIdentity,{draftId:draft.id,centerId:scope.centerId,payerParentUserId:proof.payerParentUserId,draftVersion:draft.version,billId,billVersion:summary.bill.version,studentProfileIds:draft.items.map(i=>i.studentProfileId)}):proof;
  const lines=summary.items.map(i=>({label:i.descriptionSnapshot+" · SL "+i.quantity+" · "+i.unitPriceMinor.toLocaleString("vi-VN")+" ₫",...(identity?.students.some(s=>s.studentProfileId===i.studentProfileId&&s.display.state==="AVAILABLE")?{target:{kind:"subscription" as const,id:i.subscriptionId,studentId:i.studentProfileId,label:i.descriptionSnapshot}}:{})}));
  detailRelations.set(billId,{parent:identity?[linked("parent",identity.payerParentUserId,identity.payerDisplay)]:[],students:identity?identity.students.map(s=>linked("student",s.studentProfileId,s.display)):[],lines});
  const projected=draft?projectBill(draft,summary):{...projectBillTable(proof),due:summary.bill.dueOn,updatedAt:summary.bill.updatedAt,
   payments:summary.transactions.map(t=>[t.occurredAt,t.method,t.transactionKind,t.amountMinor+" ₫",t.status].join(" · ")).join("\n")||"Chưa có giao dịch."};
  return {row:{...projected,id:billId,center:centerLabel??null,lines:lines.map(l=>l.label).join("\n")||"Chưa có Subscription."},centerId:scope.centerId,version:String(summary.bill.version)};
 }
 };
 return {provider,resolveAlias:(id:string)=>aliases.get(id),lookup:(id:string,detail=false)=>detail?detailRelations.get(id):relations.get(id)};
}

// One cache per authenticated adapter scope object, never per Center ID or global actor.
// The canonical adapter passes this exact immutable scope to every authorized read.
type BillScope=Parameters<SurfaceProvider<F>["list"]>[1];
const issuedSources=new WeakMap<BillScope,ReturnType<typeof createIssuedBillSource>>();
export function bindIssuedBillSource(scope:BillScope,centerLabel?:string){
 if(scope.surface!=="BO"||issuedSources.has(scope))throw Error("Invalid Bill adapter scope");
 const source=createIssuedBillSource(undefined,centerLabel);issuedSources.set(scope,source);return source;
}
function requireIssuedSource(scope:BillScope){const source=issuedSources.get(scope);if(!source)throw Error("Bill adapter not bound");return source;}
export const issuedBillProvider:SurfaceProvider<F>={pagination:"local-ui",
 async list(query,scope,fetcher,signal){return requireIssuedSource(scope).provider.list(query,scope,fetcher,signal)},
 async detail(id,scope,fetcher,signal){return requireIssuedSource(scope).provider.detail(id,scope,fetcher,signal)}
};
