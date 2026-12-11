import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {M11_TOS_SHIFT_HEADER as marker,M11_TOS_SHIFT_FLAG,M11_TOS_STATION_READ_FLAG,encodeM11TosShiftScope,createM11TosShiftFetch,decideM11TosShiftIngress} from "./tos-m11-native-shift";
import {guardM11TosShiftFacade,type M11TosShiftFacadeEnv} from "./tos-m11-native-shift.server";
import {m11NativeShiftPorts} from "./tos-m11-native-shift-ports";
import {parseStaffTvRead} from "./pnr-tv-station-read";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
const uuid=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={actorId:uuid(1),staffId:uuid(2),centerId:uuid(3)},other=uuid(4);
const host="tos.pinohouse.art",origin="https://"+host,base="/api/tos-learning/pinoria/tv-policies/",visible=base+"visible",q="?centerId="+scope.centerId;
const baseEnv={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",TOS_PRODUCTION_ADMISSION:"m11-shell-only-v1",TOS_PRODUCTION_NATIVE_BE:M11_TOS_SHIFT_FLAG};
const env={...baseEnv,TOS_PRODUCTION_STATION_READS:M11_TOS_STATION_READ_FLAG};
const context={userId:scope.actorId,staffMemberId:scope.staffId,founderMode:false,centers:[{id:scope.centerId,displayName:"Synthetic",key:"QA",timeZone:"Asia/Ho_Chi_Minh"}],termWeeks:[]};
const rows=[{id:"tvp1-default",name:"Synthetic Default",scope:"DEFAULT"},{id:"tvp1-center-"+scope.centerId,name:"Synthetic TV",scope:"CENTER"},{id:"tvp2-house-ambient-"+scope.centerId,name:"Synthetic House",scope:"CENTER"}];
const projection={data:{centerId:scope.centerId,policies:rows}};
function req(path:string,method="GET",headers:Record<string,string>={}){return new Request(origin+path,{method,headers:{host,origin,"sec-fetch-site":"same-origin",[marker]:encodeM11TosShiftScope(scope),cookie:"pino_staff_password_session=synthetic",...headers}});}
test("PAP-2706 native Station allows only exact Center-scoped TV metadata when separately admitted",()=>{
 assert.equal(decideM11ShellRequest(req(visible+q),baseEnv).kind,"deny");
 assert.equal(decideM11ShellRequest(req(visible+q),env).kind,"tos-native-api");
 for(const r of [req(visible),req(visible+"?centerId="+other),req(visible+q+"&policyRef=tvp1-default"),req(visible+q+"&centerId="+scope.centerId),req(visible+q,"POST"),req(base+"published"+q),req("/tv/p/tvp1-center-"+scope.centerId),req("/api/tv/runtime/"+other+"/context"),req(visible+q,"GET",{origin:"https://evil.invalid"})])assert.equal(decideM11TosShiftIngress(r,env)?.kind,"deny",r.url);
});
test("PAP-2706 Station guard requires actual own Staff and Center proof and rejects malformed Core metadata",async()=>{
 let value:unknown=context;const calls:unknown[]=[];
 const e:M11TosShiftFacadeEnv={...env,PINO_WORKFORCE_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic");calls.push(r);return {status:200,requestId:"synthetic",body:{data:value}};}}};
 const auth={kind:"password" as const,token:"synthetic"};
 assert.equal(await guardM11TosShiftFacade(req(visible+q),e,auth,{centerId:scope.centerId},visible),null);
 assert.deepEqual(calls,[{method:"GET",path:"/context"}]);value={...context,staffMemberId:other};
 assert.equal((await guardM11TosShiftFacade(req(visible+q),e,auth,{centerId:scope.centerId},visible))?.status,401);
 assert.equal(parseStaffTvRead(projection,scope.centerId).length,3);
 const shared={id:"tvp1-center-"+other,name:"Shared TV",scope:"CENTER"};
 assert.deepEqual(parseStaffTvRead({data:{centerId:scope.centerId,policies:[shared]}},scope.centerId),[{tvId:shared.id,name:shared.name,visibilityScope:"CENTER",centerIds:[scope.centerId]}]);
 assert.deepEqual(parseStaffTvRead({data:{centerId:scope.centerId,policies:[{...shared,scope:"DEFAULT"}]}},scope.centerId),[{tvId:shared.id,name:shared.name,visibilityScope:"DEFAULT",centerIds:[]}]);
 for(const bad of [{id:"tvp2-house-ambient-"+other,name:"Foreign instance",scope:"CENTER"},{id:"tvp1-default",name:"Wrong scope",scope:"CENTER"},{...rows[1],viewerUrl:"https://example.invalid"}])assert.throws(()=>parseStaffTvRead({data:{centerId:scope.centerId,policies:[bad]}},scope.centerId));
 assert.throws(()=>parseStaffTvRead({data:{centerId:other,policies:[shared]}},scope.centerId));
});
test("PAP-2706 native Station renderer uses existing Center-filtered adapter and locks Viewer, not inventory zero",async()=>{
 const calls:string[]=[];let actor=context;
 const fetcher:typeof fetch=async(input,init)=>{const p=new URL(String(input),origin).pathname;calls.push(p);assert.equal(new Headers(init?.headers).get(marker),encodeM11TosShiftScope(scope));if(p==="/api/workforce/context")return Response.json({data:actor});if(p===visible)return Response.json(projection);throw Error("unexpected route");};
 const ports=m11NativeShiftPorts(scope,fetcher,false,true);assert.ok(ports.stationRead);
 assert.equal((await ports.stationRead(scope.centerId,[scope.centerId],{})).length,3);
 assert.deepEqual(calls,[visible,"/api/workforce/context"]);
 const n=calls.length;await assert.rejects(async()=>ports.stationRead!(other,[scope.centerId,other],{}));
 const raw=createM11TosShiftFetch(scope,fetcher,false,true);await assert.rejects(raw(base+"published"+q));assert.equal(calls.length,n);
 actor={...context,staffMemberId:other};await assert.rejects(ports.stationRead(scope.centerId,[scope.centerId],{}));
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8"),ui=readFileSync("app/components/tos-vnext/TosVNextStation.tsx","utf8"),tv=readFileSync("app/components/tos-vnext/StationLogicalTv.tsx","utf8"),bff=readFileSync("app/api/tos-learning/[...path]/route.ts","utf8");
 assert.match(page,/route.app==="station"&&nativeTosStationReadsEnabled/);assert.match(ui,/model=unavailableOpsReadModel\(\)/);assert.match(ui,/viewerEnabled=\{!nativeStationRead\}/);assert.match(tv,/viewerEnabled&&readStatus==="ready"/);assert.match(bff,/parseStaffTvRead\(result.body,scope.centerId\)/);
});
