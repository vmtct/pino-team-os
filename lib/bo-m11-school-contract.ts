/** PAP-2706: exact existing School and Billing readers. No new command aperture. */
import {billTableCenter,billTableQuery,billTableRoot} from "./bo-bill-table-contract";
export const M11_CLASSES="/bo/running-classes",M11_ENROLLMENTS="/bo/enrollments",M11_BILLS="/bo/bills";
const enrollment="/api/bo/school/enrollments",draft="/api/bo/billing/bill-drafts",issued="/api/bo/billing/bills";
const UUID="[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}";
const id=(v:string|null)=>v!==null&&new RegExp("^"+UUID+"$").test(v);
export function m11SchoolModule(path:string){return path===M11_CLASSES?"running-classes":path===M11_ENROLLMENTS?"enrollments":path===M11_BILLS?"bills":null;}
export function targetsM11School(path:string){return [M11_CLASSES,M11_ENROLLMENTS,M11_BILLS,enrollment,draft,billTableRoot].some(p=>path===p||path.startsWith(p+"/"));}
export function m11SchoolPage(path:string,q:URLSearchParams){
 if(!m11SchoolModule(path))return null;
 for(const k of q.keys())if(!["centerId","record"].includes(k)||q.getAll(k).length!==1||!id(q.get(k)))return null;
 return {path,centerId:q.get("centerId")};
}
export function m11SchoolReadApi(url:URL,method:string,selected?:string){
 const p=url.pathname,q=url.searchParams,center=q.get("centerId");
 if(method!=="GET"||!id(center)||selected!==undefined&&selected!==center)return null;
 if(p===enrollment){
  for(const k of q.keys())if(!["centerId","limit","beforeCreatedAt","beforeSubscriptionId"].includes(k)||q.getAll(k).length!==1)return null;
  const limit=q.get("limit"),date=q.get("beforeCreatedAt"),cursor=q.get("beforeSubscriptionId");
  if(limit!==null&&(!/^[1-9][0-9]*$/.test(limit)||Number(limit)>100))return null;
  if((date===null)!==(cursor===null)||cursor!==null&&(!id(cursor)||date!.length>40||!Number.isFinite(Date.parse(date!))))return null;
  return {path:M11_ENROLLMENTS,centerId:center!,permission:"membership.subscription.view"};
 }
 if(p.startsWith(billTableRoot+"/")){if(billTableCenter(p)!==center||!billTableQuery(q,center!))return null;}
 else if(new RegExp("^"+draft+"/"+UUID+"$").test(p)){if(q.size!==1)return null;}
 else if(new RegExp("^"+issued+"/"+UUID+"$").test(p)){if(!m11IssuedBillQuery(url,method))return null;}
 else return null;
 return {path:M11_BILLS,centerId:center!,permission:"billing.view"};
}
/** Issued Bill summary is an existing production path; scope only the native client variant. */
export function targetsM11IssuedBill(url:URL,method:string){return method==="GET"&&new RegExp("^"+issued+"/"+UUID+"$").test(url.pathname)&&(url.searchParams.has("centerId")||url.searchParams.has("draftId"));}
export function m11IssuedBillQuery(url:URL,method:string){
 const q=url.searchParams,centerId=q.get("centerId"),draftId=q.get("draftId");
 if(!targetsM11IssuedBill(url,method)||q.size!==2||q.getAll("centerId").length!==1||q.getAll("draftId").length!==1||!id(centerId)||!id(draftId))return null;
 return {centerId:centerId!,draftId:draftId!,billId:url.pathname.slice(issued.length+1)};
}
