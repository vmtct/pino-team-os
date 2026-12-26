// PAP-2942: GET-only same-origin facade; Core repeats exact Center and feature ACL.
import {callBoAccessCoreWithCredential,type BoAccessCoreBinding} from "./bo-core";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {issuedBillTarget,issuedBillQuery,parseIssuedBillPage,parseIssuedBillRow,parseSubscriptionBillRelation} from "./bo-issued-bill-contract";
import {billingHostAllowed,type BillingProfile} from "./bo-billing-host";
type Env=TeamAccessEnv&BillingProfile&{PINO_BO_CORE:BoAccessCoreBinding};
const json=(body:unknown,status:number)=>Response.json(body,{status,headers:{"cache-control":"no-store"}});
const error=(status:number,message:string)=>json({error:{message}},status);
export async function handleBoIssuedBillRequest(request:Request,env:Env):Promise<Response>{
 try{
  const url=new URL(request.url),target=issuedBillTarget(url.pathname);
  if(url.protocol!=="https:"||!billingHostAllowed(request,env)||url.hash||url.username||url.password||
   request.headers.has("host")&&request.headers.get("host")!==url.host||!target)return error(404,"Not found");
  if(request.method!=="GET")return error(405,"Method not allowed");
  if(request.headers.has("origin")&&request.headers.get("origin")!==url.origin||request.headers.get("sec-fetch-site")==="cross-site")return error(403,"Wrong origin");
  const query=issuedBillQuery(url.searchParams,target);
  if(!query)return error(400,"Exactly one matching Center and valid pagination are required");
  const credential=await teamCredential(request,env,"BO");
  const prefix="billing/"+(target.kind==="reverse"?"subscription-bills":"issued-bill-table")+"/center/"+target.centerId;
  const params=new URLSearchParams({limit:String(query.limit)});
  if(query.after!==null)params.set("after",query.after);
  const path=target.kind==="list"?prefix+"?"+params:prefix+(target.kind==="exact"?"/bill/":"/subscription/")+target.recordId;
  const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{method:"GET",path,resource:{centerId:target.centerId}},credential);
  if(result.status!==200)return error([400,401,403,404,409,429,503].includes(result.status)?result.status:502,"Issued Bill read unavailable");
  try{
   const data=(result.body as {data?:unknown})?.data;
   return json({data:target.kind==="list"?parseIssuedBillPage(data,target.centerId,query.limit):
    target.kind==="exact"?parseIssuedBillRow(data,target.centerId,target.recordId):
     parseSubscriptionBillRelation(data,target.centerId,target.recordId!)},200);
  }catch{return error(502,"Invalid Center-bound issued Bill response");}
 }catch(e){if(e instanceof TeamAuthError)return error(e.status,e.message);return error(503,"Bill service unavailable");}
}
