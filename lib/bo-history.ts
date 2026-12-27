import {callBoAccessCoreWithCredential,type BoAccessCoreBinding} from "./bo-core";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "./team-auth";
import {billingHostAllowed,type BillingProfile} from "./bo-billing-host";

type Env=TeamAccessEnv & BillingProfile & {PINO_BO_CORE:BoAccessCoreBinding};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const headers={"cache-control":"no-store"};
const deny=(status:number)=>Response.json({error:{message:"Historical import unavailable"}},{status,headers});

export async function importHistory(request:Request,env:Env):Promise<Response>{
  const url=new URL(request.url);
  if(env.APP_ENV!=="staging"||!billingHostAllowed(request,env)||
    url.pathname!=="/api/bo/billing/historical-bills"||url.search)return deny(404);
  if(request.method!=="POST")return deny(405);
  if(request.headers.get("origin")!==url.origin||
    (request.headers.get("sec-fetch-site")??"same-origin")!=="same-origin")return deny(403);
  const idempotencyKey=request.headers.get("idempotency-key")?.trim();
  if(!idempotencyKey||idempotencyKey.length>200||
    request.headers.get("content-type")?.split(";")[0]?.trim()!=="application/json")return deny(400);
  try{
    const credential=await teamCredential(request,env,"BO");
    const body=await request.json().catch(()=>null);
    if(body?.scope!=="HISTORY_ONLY"||typeof body.centerId!=="string"||!uuid.test(body.centerId))return deny(400);
    // Core enforces Founder authority for this Center and validates every line and receipt.
    const result=await callBoAccessCoreWithCredential(env.PINO_BO_CORE,{
      method:"POST",path:"billing/historical-bills",resource:{centerId:body.centerId},idempotencyKey,body
    },credential);
    const {status}=result;
    if(status!==200&&status!==201)return deny([400,401,403,404,409,429,503].includes(status)?status:502);
    const data=(result.body as {data?:{billId?:unknown;scope?:unknown;replayed?:unknown}})?.data;
    if(typeof data?.billId!=="string"||!uuid.test(data.billId)||data.scope!=="HISTORY_ONLY"||
      data.replayed!==(status===200))return deny(502);
    return Response.json({data:{billId:data.billId,scope:data.scope,replayed:data.replayed}},{status,headers});
  }catch(e){return deny(e instanceof TeamAuthError?e.status:503);}
}
