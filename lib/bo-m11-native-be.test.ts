import test from "node:test";
import assert from "node:assert/strict";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {handleHoProductionWorkerRequest} from "./ho-production-worker-routing";
import {M11_BO_NATIVE_LEAD_PATH as page,M11_BO_NATIVE_LEAD_API as api} from "./bo-m11-native-be";
const id="01a03c6e-cc58-7d81-ac8e-123456789abc",host="bo.pinohouse.art",origin="https://"+host;
const env={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const req=(p:string,method="GET",headers:Record<string,string>={})=>new Request(origin+p,{method,headers:{host,origin,...headers}});
test("PAP-2706 exact native Lead renderer is selected only by trusted release flag, never by Stage fixture",()=>{
 for(const p of [page,page+"?lead="+id+"&tab=history",page+"?quickView="+id,page+"?centerId="+id]){
  assert.equal(decideM11ShellRequest(req(p),env).kind,"bo-native");
 }
 assert.equal(decideM11ShellRequest(req(page),{...env,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"bo");
 for(const p of [page+"?m1Preview=1",page+"?lead=LEAD-MOCK-001",page+"?centerId="+id+"&centerId="+id,page+"/",page+"?returnTo=/ho"])assert.equal(decideM11ShellRequest(req(p),env).kind,"deny");
 assert.equal(decideM11ShellRequest(req(page,"POST"),env).kind,"deny");
 assert.equal(decideM11ShellRequest(req(page,"GET",{host:"bo.staging.pinohouse.art"}),env).kind,"deny");
 assert.equal(decideM11ShellRequest(req("/bo/parents"),env).kind,"bo-native");
});
test("PAP-2706 exact native Lead API uses app not assets, denies unqualified commands",async()=>{
 const good=[req(api,"POST"),req(api+"/search","POST"),req(api+"/"+id),req(api+"/"+id+"/history?limit=2"),req(api+"/"+id+"/contact","POST"),req(api+"/manual-centers"),req(api+"/"+id+"/intents/"+id+"/recovery","POST")];
 const bad=[req(api,"GET"),req(api+"/search","GET"),req(api+"/search?centerId="+id,"POST"),req(api+"/"+id+"/members/"+id+"/confirm","POST"),req(api+"/"+id+"/contact","POST",{origin:"https://evil.invalid"}),req(api+"/search","POST",{"next-action":"x"}),req(api+"/"+id+"/"),req(api+"/"+id+"/history?limit=1&limit=2")];
 const calls:string[]=[];
 const e={...env,ASSETS:{async fetch(){calls.push("assets");return new Response("assets")}}};
 const app=async()=>{calls.push("app");return new Response("app")},legacy=async()=>{calls.push("legacy");return new Response("legacy")};
 for(const r of good){assert.equal(decideM11ShellRequest(r,env).kind,"bo-native-api");assert.equal(await (await handleHoProductionWorkerRequest(r,e,app,legacy)).text(),"app");}
 for(const r of bad){assert.equal(decideM11ShellRequest(r,env).kind,"deny");assert.equal((await handleHoProductionWorkerRequest(r,e,app,legacy)).status,404);}
 assert.deepEqual(calls,good.map(()=>"app"));
 assert.equal(decideM11ShellRequest(req(api+"/search","POST"),{...env,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"legacy");
 assert.equal(decideM11ShellRequest(req("/api/bo/learning/piner-posts"),env).kind,"deny");
});
