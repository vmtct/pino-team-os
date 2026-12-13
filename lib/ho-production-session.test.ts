import test from "node:test";
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { HoProductionSessionEnv, hoProductionSessionTarget, verifyHoProductionSession, acceptHoProductionIssuedSession, hoProductionSessionToken, hoProductionSessionDenied } from "./ho-production-session";
import { BoShellGateError } from "./bo-shell-gate";
import { HO_PRODUCTION_ORIGIN as origin, HO_PRODUCTION_HOSTNAME as host } from "./ho-production-admission";
const founder="fixture-founder", token="fixture-token";
const req=(path="/api/staff-auth/status",method="GET",headers:Record<string,string>={},base=origin)=>new Request(base+path,{method,headers:{host,origin,...headers}});
const code=(status:number)=>(e:unknown)=>e instanceof BoShellGateError&&e.status===status;
function fixture(){
 const calls:string[]=[];
 const state={userId:founder,contextId:founder,pending:false,contextStatus:200,errorCode:"",proof:true,expired:false};
 const env:HoProductionSessionEnv={APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:founder,
 PINO_STAFF_PASSWORD_CORE:{
 async login(){throw new Error("Unexpected live command");},
 async status(t){assert.equal(t,token);calls.push("status");if(state.expired)throw new Error("Session invalid");return {userId:state.userId,email:"fixture@example.invalid",staffMemberId:null,passwordChangeRequired:state.pending};},
 async changePassword(){throw new Error("Unexpected live command");},
 async logout(t){assert.equal(t,token);calls.push("logout");return {revoked:true};}},
 PINO_BO_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,token);assert.equal(r.method,"GET");calls.push(r.path);return r.path==="context"?{status:state.contextStatus,requestId:"fixture",body:state.contextStatus===200?{data:{userId:state.contextId,email:"fixture@example.invalid",surface:"BO",entitled:true}}:{error:{code:state.errorCode}}}:{status:state.proof?200:403,requestId:"fixture",body:{data:{admitted:state.proof}}};}}};
 return {env,state,calls};
}
test("PAP-1017 direct auth facade denies disabled/mismatched HO requests before Core, preserves other hosts",()=>{
 const {env,calls}=fixture();
 for(const path of ["/api/staff-auth/login","/api/staff-auth/logout","/api/staff-auth/change-password"]) {
  assert.equal(hoProductionSessionTarget(req(path,"POST"),env,path,"POST"),true);
  for(const r of [req(path,"POST",{origin:"https://bo.pinohouse.art"}),req(path,"POST",{host:"ho.pinohouse.art:443"}),req(path,"POST",{},"https://bo.pinohouse.art"),req(path+"?x=1","POST")])assert.throws(()=>hoProductionSessionTarget(r,env,path,"POST"),code(404));
  assert.throws(()=>hoProductionSessionTarget(req(path,"POST"),{...env,HO_PRODUCTION_ADMISSION:undefined},path,"POST"),code(404));
 }
 assert.equal(hoProductionSessionTarget(req("/api/staff-auth/login","POST",{host:"bo.pinohouse.art"},"https://bo.pinohouse.art"),env,"/api/staff-auth/login","POST"),false);
 assert.deepEqual(calls,[]);
});
test("PAP-1017 live status and independent Founder proof are required before accepting a normal session",async()=>{
 const {env,state,calls}=fixture();
 assert.equal((await verifyHoProductionSession(req(),env,token)).userId,founder);assert.deepEqual(calls,["status","context","ho/admission"]);calls.length=0;
 state.userId="fixture-manager";await assert.rejects(verifyHoProductionSession(req(),env,token),code(403));assert.deepEqual(calls,["status"]);calls.length=0;
 state.userId=founder;state.proof=false;await assert.rejects(verifyHoProductionSession(req(),env,token),code(403));assert.deepEqual(calls,["status","context","ho/admission"]);calls.length=0;
 state.expired=true;await assert.rejects(verifyHoProductionSession(req(),env,token),/Session invalid/);assert.deepEqual(calls,["status"]);calls.length=0;
 await assert.rejects(verifyHoProductionSession(req(),{...env,PINO_BO_CORE:undefined},token),code(503));assert.deepEqual(calls,[]);
 await assert.rejects(verifyHoProductionSession(req(),env,""),code(401));assert.deepEqual(calls,[]);
});
test("PAP-1017 pending password transition is cohort-only, exact Core code only, no Founder read grant",async()=>{
 const {env,state,calls}=fixture();state.pending=true;state.contextStatus=403;state.errorCode="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED";
 assert.equal((await verifyHoProductionSession(req(),env,token)).passwordChangeRequired,true);assert.deepEqual(calls,["status","context"]);calls.length=0;
 await assert.rejects(verifyHoProductionSession(req(),env,token,founder,false),code(403));
 state.errorCode="ACCESS_DENIED";await assert.rejects(verifyHoProductionSession(req(),env,token),code(403));
 state.errorCode="ACCESS_STAFF_PASSWORD_CHANGE_REQUIRED";state.userId="fixture-manager";await assert.rejects(verifyHoProductionSession(req(),env,token),code(403));
 state.userId=founder;state.contextStatus=503;await assert.rejects(verifyHoProductionSession(req(),env,token),code(503));
});
test("PAP-1017 denies and revokes issued session on wrong principal or missing post-change Founder proof",async()=>{
 const {env,state,calls}=fixture();
 await acceptHoProductionIssuedSession(req(),env,{token,userId:founder,passwordChangeRequired:false});assert.deepEqual(calls,["status","context","ho/admission"]);calls.length=0;
 await assert.rejects(acceptHoProductionIssuedSession(req(),env,{token,userId:"fixture-manager",passwordChangeRequired:false},false,founder),code(403));assert.deepEqual(calls,["logout"]);calls.length=0;
 state.proof=false;await assert.rejects(acceptHoProductionIssuedSession(req(),env,{token,userId:founder,passwordChangeRequired:false},false),code(403));assert.deepEqual(calls,["status","context","ho/admission","logout"]);
 const denied=hoProductionSessionDenied(new BoShellGateError(403,"private detail"));assert.equal(denied.status,403);assert.equal(denied.headers.get("set-cookie"),null);assert.doesNotMatch(await denied.text(),/private detail/);
});
test("PAP-1017 session facade integrates checks before cookies or command execution; no HO credential bootstrap",()=>{
 const login=readFileSync("app/api/staff-auth/login/route.ts","utf8"),change=readFileSync("app/api/staff-auth/change-password/route.ts","utf8"),status=readFileSync("app/api/staff-auth/status/route.ts","utf8"),logout=readFileSync("app/api/staff-auth/logout/route.ts","utf8");
 assert.ok(login.indexOf("hoProductionSessionTarget(request")<login.indexOf("request.json"));
 assert.ok(login.indexOf("acceptHoProductionIssuedSession(request")<login.indexOf("headers.append"));
 assert.match(login,/ho \? await env\.PINO_STAFF_PASSWORD_CORE\.login/);
 assert.ok(change.indexOf("verifyHoProductionSession(request")<change.indexOf("PINO_STAFF_PASSWORD_CORE.changePassword"));
 assert.ok(change.indexOf("acceptHoProductionIssuedSession(request")<change.indexOf("headers.append"));
 assert.match(status,/ho \? await verifyHoProductionSession/);
 assert.match(logout,/hoProductionSessionToken\(request\)/);
 assert.equal(hoProductionSessionToken(req("/api/staff-auth/logout","POST",{cookie:"pino_support_session=fixture-support"})),"");
});
