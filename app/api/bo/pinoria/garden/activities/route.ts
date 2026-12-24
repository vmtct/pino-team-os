import {getCloudflareContext} from "@opennextjs/cloudflare";
import {callBoAccessCoreWithStaffPassword,type BoAccessCoreBinding} from "@/lib/bo-core";
import {teamCredential,TeamAuthError,type TeamAccessEnv} from "@/lib/team-auth";

export const dynamic="force-dynamic";
type Env=TeamAccessEnv & {APP_ENV?:string;PINO_BO_CORE:BoAccessCoreBinding};
const headers={"cache-control":"private, no-store"};
const fail=(status:number)=>Response.json({error:{code:"GARDEN_ACTIVITY_UNAVAILABLE"}},{status,headers});

async function handle(request:Request){
  const url=new URL(request.url);
  const origin="https://bo.staging.pinohouse.art";
  if(url.origin!==origin)return fail(404);
  const {env}=await getCloudflareContext({async:true}) as unknown as {env:Env};
  if(env.APP_ENV!=="staging")return fail(404);
  const centerId=url.searchParams.get("centerId");
  if(!centerId||!/^([a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12})$/.test(centerId)||
    Array.from(url.searchParams).length!==1)return fail(400);
  const write=request.method==="POST";
  const key=request.headers.get("idempotency-key")?.trim();
  if(write){
    if(request.headers.get("origin")!==origin)return fail(403);
    if(!key||key.length>160||request.headers.get("content-type")?.split(";")[0].trim()!=="application/json")return fail(400);
  }else if(request.method!=="GET"||key)return fail(400);
  try{
    const credential=await teamCredential(request,env,"BO");
    if(credential.kind!=="password")return fail(403);
    let body:unknown;
    if(write){
      const length=Number(request.headers.get("content-length"));
      if(!Number.isSafeInteger(length)||length<1||length>8192)return fail(400);
      try{body=await request.json();}catch{return fail(400);}
      if(!body||typeof body!=="object"||Array.isArray(body))return fail(400);
    }
    const result=await callBoAccessCoreWithStaffPassword(env.PINO_BO_CORE,{
      method:request.method,path:"pinoria/garden/activities",resource:{centerId},
      ...(write?{body,idempotencyKey:key}:{})
    },credential.token);
    return Response.json(result.body,{status:result.status,headers});
  }catch(error){return fail(error instanceof TeamAuthError?error.status:502);}
}
export const GET=handle;
export const POST=handle;
