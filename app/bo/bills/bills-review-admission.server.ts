import {handleBoBillTableRequest} from "@/lib/bo-bill-table-handler";
import {authorizeBoShell} from "@/lib/bo-shell-gate";
import {handleBoOperationalReadRequest,type BoReadEnv} from "@/lib/bo-read-handler";
import {loadAuthorizedDirectoryCenters} from "../pinoria-avatars/centers";
import {loadBoBillTable} from "@/lib/bo-bill-table-client";
import {BILLS_REVIEW_HOST,reviewActor,reviewRoute,type ReviewQuery} from "./bills-review-admission";
export async function authorizeBillsReview(path:string,headers:Headers,q:ReviewQuery,env:BoReadEnv&{PAP2942_BILLS_M1_REVIEW?:string}){
 if(typeof window!=="undefined"||!reviewRoute(path,headers.get("host")??"",q,env))throw Error("Bills review denied");
 const centerId=q.centerId;
 if(typeof centerId!=="string")throw Error("Bills review denied");
 const actor=await authorizeBoShell(headers,env);if(!reviewActor(actor))throw Error("Bills review denied");
 const ctl=new AbortController();
 try{
 const read:typeof fetch=async(resource,init)=>{
  const url=new URL(String(resource),"https://"+BILLS_REVIEW_HOST);
  const billTable="/api/bo/billing/bill-table/center/"+centerId;
  if(url.origin!=="https://"+BILLS_REVIEW_HOST||init?.method!=="GET"||url.hash||!(url.pathname===billTable||["/api/bo/centers","/api/bo/workforce/planning/bootstrap"].includes(url.pathname)))throw Error("Unexpected review proof");
  const request=new Request(url,{method:"GET",headers,signal:ctl.signal});
  // Match the dedicated Center bill-table GET route. The general reader rejects this path.
  if(url.pathname===billTable)return handleBoBillTableRequest(request,env);
  return handleBoOperationalReadRequest(request,env,url.pathname.slice("/api/bo/".length));
 };
 const choices=await loadAuthorizedDirectoryCenters(read,ctl.signal);
 if(!choices.centers.some(c=>c.id===centerId))throw Error("Bills review Center denied");
 await loadBoBillTable(centerId,read,ctl.signal);
 const current=await authorizeBoShell(headers,env);if(!reviewActor(current)||current.userId!==actor.userId)throw Error("Bills review denied");
 return Object.freeze({centerId,actorId:current.userId,centerSource:choices.source});
 }finally{ctl.abort()}
}
