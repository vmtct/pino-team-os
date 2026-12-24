import {authorizeHoShell} from "./ho-auth";
import {HO_STAGING_HOSTNAME} from "./host-boundary";
import {teamCredentialFromHeaders} from "./team-auth";
import {BoShellGateError} from "./bo-shell-gate";
import {bytes,type HoWorldEnv} from "./ho-world-handler";
import {gardenRoute} from "./ho-garden-contract";

export type {HoWorldEnv};
const fields = {
  collection:["key","kind","name","config","reason"],
  update:["expected","name","config","reason"],
  transition:["expected","reason"],
  activate:["worldVersion","reason"],
};
const reply=(status:number,body:unknown,id?:string)=>Response.json(body,{status,headers:{
  "cache-control":"private, no-store", ...(id?{"x-request-id":id}:{})
}});
const fail=(status:number,code:string)=>reply(status,{error:{code}});

export async function handleHoGardenRequest(request:Request,env:HoWorldEnv) {
  const u=new URL(request.url), method=request.method;
  const route=gardenRoute(u.pathname,method);
  if(!route || env.APP_ENV!=="staging" || u.origin!=="https://"+HO_STAGING_HOSTNAME ||
     request.headers.get("host")!==HO_STAGING_HOSTNAME || u.search || u.hash)
    return fail(404,"NOT_FOUND");
  if(method!=="GET" && request.headers.get("origin")!==u.origin) return fail(403,"ORIGIN_REQUIRED");
  try {
    const session=await authorizeHoShell(request.headers,env);
    const credential=await teamCredentialFromHeaders(request.headers,env,"BO");
    if(credential.kind!=="password") return fail(401,"AUTH_REQUIRED");
    const core=env.PINO_HO_WORLD_CORE;
    if(!core?.executeWithStaffPassword) return fail(503,"HO_WORLD_CORE_NOT_CONFIGURED");
    const call:{method:string;path:string;body?:unknown;idempotencyKey?:string}={
      method,path:u.pathname.slice("/api/ho/".length)
    };
    let read=route==="read";
    if(route!=="read"){
      if(request.headers.get("content-type")?.split(";")[0].trim().toLowerCase()!=="application/json")
        return fail(415,"JSON_REQUIRED");
      const raw=await bytes(request,96*1024);
      let body:unknown;
      try {body=JSON.parse(new TextDecoder("utf-8",{fatal:true}).decode(raw));}
      catch {return fail(400,"INVALID_JSON");}
      if(!body || typeof body!=="object" || Array.isArray(body)) return fail(400,"INVALID_BODY");
      const b=body as Record<string,unknown>;
      if(route==="collection" && "after" in b){
        if(Object.keys(b).length!==1 || typeof b.after!=="string" || !b.after || b.after.length>120)
          return fail(400,"INVALID_CURSOR");
        read=true;
      } else {
        const required=fields[route];
        if(Object.keys(b).length!==required.length || !required.every(k=>Object.hasOwn(b,k)))
          return fail(400,"INVALID_FIELDS");
        const key=request.headers.get("idempotency-key")?.trim();
        if(!key || key.length>160) return fail(400,"INVALID_IDEMPOTENCY");
        call.idempotencyKey=key;
      }
      call.body=body;
    }
    if(!session.permissionKeys.includes(read?"pinoria.world.view":"pinoria.world.manage"))
      return fail(403,"ACCESS_PERMISSION_DENIED");
    const result=await core.executeWithStaffPassword(call,credential.token);
    return reply(result.status,result.body,result.requestId);
  } catch(e){
    if(e instanceof BoShellGateError) return fail(e.status,e.code??"HO_ACCESS_DENIED");
    if(e instanceof RangeError) return fail(413,"PAYLOAD_TOO_LARGE");
    if(e instanceof SyntaxError) return fail(400,"INVALID_BODY");
    return fail(503,"HO_GARDEN_UNAVAILABLE");
  }
}
