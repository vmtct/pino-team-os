import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {M11_DIARY_API,M11_DIARY_PAGE,readM11DiaryMissionLabels} from "./bo-m11-diary-contract";
import {handleBoOperationalReadRequest} from "./bo-read-handler";
import {boProductionDiarySession} from "./workspace-adapters/session";
import {productionDiaryProvider,diaryQueryForDay} from "../app/bo/classroom-diaries/schema";
import type {BoAccessRequest} from "./bo-core";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),other=id(2),diary=id(3),actor=id(4),manager=id(5),student=id(6),mission=id(7),linkId=id(8),program=id(9);
const config={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const host="bo.pinohouse.art",origin="https://"+host,api=M11_DIARY_API,page=M11_DIARY_PAGE,q="?centerId="+center,day="2026-12-12",list=api+q+"&localDate="+day+"&limit=100&offset=0",detail=api+"/"+diary+q,links=api+"/"+diary+"/mission-links"+q;
const row={id:diary,centerId:center,studentId:student,registeredByUserId:actor,teachingContextKey:"class:"+day,pathKey:program,runningClassId:null,registeredAt:day+"T01:00:00Z",updatedAt:day+"T01:01:00Z",status:"REGISTERED",notes:"Synthetic",interest:null,difficulty:null,version:1};
const result={centerId:center,localDate:day,diaries:[row],hasMore:false,limit:100,offset:0};
const link={id:linkId,diaryId:diary,missionId:mission,missionCode:"SYNTHETIC",missionName:"Synthetic Mission",missionStatus:"ACTIVE",assignmentId:null,linkedAt:day+"T01:02:00Z",linkedByUserId:actor};
function req(p:string,method="GET",headers:Record<string,string>={}){return new Request(origin+p,{method,headers:{host,cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...headers}});}
test("PAP-2706 exact BO Diary read aperture, no media, writer or generic Mission catalog",()=>{
 for(const p of [page,page+q,page+q+"&record="+diary])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native",p);
 for(const p of [list,detail,links])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native-api",p);
 for(const p of [api,api+q,api+q+"&localDate=2026-02-30",list+"&limit=20",detail+"&actorId="+actor,links+"&offset=0",api+"/"+diary+"/evidence"+q,api+"/"+diary+"/mission-links/extra"+q,page+q+"&fixture=1",page+q+"&record=bad"])assert.equal(decideM11ShellRequest(req(p),config).kind,"deny",p);
 for(const method of ["HEAD","POST","PATCH","DELETE"])assert.equal(decideM11ShellRequest(req(links,method),config).kind,"deny");
 assert.equal(decideM11ShellRequest(req(links,"GET",{"sec-fetch-site":"cross-site"}),config).kind,"deny");
 assert.equal(decideM11ShellRequest(req(page+q),{...config,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"bo");
});
test("PAP-2706 Diary BFF reauthorizes password Staff and Center before and after existing Core read",async()=>{
 let grant=["team.bo.access","session.roster.view"],changed=false,read=false,payload:unknown=result;
 const calls:BoAccessRequest[]=[];
 const env={...config,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){
  calls.push(r);assert.equal(t,"synthetic");assert.equal(r.method,"GET");
  if(r.path==="context")return {status:200,requestId:"ctx",body:{data:{surface:"BO",entitled:true,userId:changed&&read?other:actor,email:"synthetic@example.invalid",staffMemberId:manager,displayName:"Synthetic",permissionKeys:grant}}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Synthetic"}]}};
  read=true;return {status:200,requestId:"read",body:{data:payload}};
 }}};
 const get=(p:string,e=env)=>handleBoOperationalReadRequest(req(p),e,p.split("?")[0]!.slice(8));
 const a=await get(list);assert.equal(a.status,200);assert.deepEqual((await a.json()).data,result);
 assert.deepEqual(calls.filter(r=>r.path.startsWith("learning/")),[{method:"GET",path:"learning/path-diaries"+q+"&localDate="+day+"&limit=100&offset=0"}]);
 calls.length=0;payload=row;assert.equal((await get(detail)).status,200);
 payload=[link];assert.equal((await get(links)).status,200);
 calls.length=0;assert.equal((await get(list.replace(center,other))).status,403);assert.equal(calls.some(c=>c.path.startsWith("learning/")),false);
 calls.length=0;grant=["team.bo.access"];assert.equal((await get(list)).status,403);assert.equal(calls.some(c=>c.path.startsWith("learning/")),false);
 grant=["team.bo.access","session.roster.view"];changed=true;read=false;payload=result;assert.equal((await get(list)).status,403);changed=false;
 payload={...result,diaries:[{...row,centerId:other}]};assert.equal((await get(list)).status,502);
 payload={...row,id:other};assert.equal((await get(detail)).status,502);
 payload=[{...link,diaryId:other}];assert.equal((await get(links)).status,502);
 calls.length=0;assert.equal((await get(list,{...env,BO_PRODUCTION_NATIVE_BE:"disabled"})).status,404);assert.equal(calls.some(c=>c.path.startsWith("learning/")),false);
});
test("PAP-2706 native Diary provider reads linked source labels, never catalog or inferred completion",async()=>{
 const seen:string[]=[];
 const fetcher:typeof fetch=async(input)=>{const u=new URL(String(input),origin);seen.push(u.pathname);assert.equal(u.searchParams.get("centerId"),center);return Response.json({data:u.pathname.endsWith("/mission-links")?[link]:u.pathname===api?result:row});};
 const signal=new AbortController().signal,scope={surface:"BO" as const,centerId:center};
 const values=await productionDiaryProvider.list(diaryQueryForDay(day),scope,fetcher,signal);
 assert.equal(values.total,1);assert.equal(values.records[0]?.row.mission,"SYNTHETIC \u2014 Synthetic Mission");
 const one=await productionDiaryProvider.detail(diary,scope,fetcher,signal);assert.equal(one?.row.mission,values.records[0]?.row.mission);
 assert.deepEqual(seen,[api,api+"/"+diary+"/mission-links",api+"/"+diary,api+"/"+diary+"/mission-links"]);
 for(const bad of [[{...link,diaryId:other}],[{...link,missionName:""}],[link,link],[{...link,missionStatus:"UNKNOWN"}]]){
  await assert.rejects(readM11DiaryMissionLabels(async()=>Response.json({data:bad}),[row],center,signal));
 }
 await assert.rejects(readM11DiaryMissionLabels(fetcher,[{...row,centerId:other}],center,signal));
});
test("PAP-2706 actor-bound native Diary transport rejects other feature, wrong Center and commands",async()=>{
 const calls:string[]=[];
 const fetcher:typeof fetch=async(input)=>{const u=new URL(String(input));calls.push(u.pathname);
 if(u.pathname==="/api/bo/context")return Response.json({data:{surface:"BO",entitled:true,userId:actor,permissionKeys:["team.bo.access","session.roster.view"]}});
 if(u.pathname==="/api/bo/centers")return Response.json({data:[{id:center,displayName:"Synthetic"}]});
 return Response.json({data:[]});};
 const s=boProductionDiarySession(origin,fetcher,{id:center,source:"centers"},actor),signal=new AbortController().signal;
 await assert.rejects(s.transport(list));assert.equal(calls.length,0);
 await s.refresh(signal);await s.transport(list);await s.transport(detail);await s.transport(links);
 const before=calls.length;
 for(const p of [detail.replace(center,other),"/api/bo/learning/missions/"+mission+q,api+"/"+diary+"/evidence"+q])await assert.rejects(s.transport(p));
 await assert.rejects(s.transport(links,{method:"POST"}));assert.equal(calls.length,before);s.dispose();
 const source=readFileSync("app/bo/classroom-diaries/page.tsx","utf8"),view=readFileSync("app/bo/classroom-diaries/BoClassroomDiariesTdd.tsx","utf8");
 assert.match(source,/await authorizeM11BoOperations/);assert.match(source,/productionActor=\{actor.userId\}/);
 assert.match(view,/productionActor\?productionDiaryProvider:diaryProvider/);assert.match(view,/boProductionDiarySession/);assert.match(view,/boProductionDiaryNavigation/);
});
