import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {m11TimekeepingHref,m11TimekeepingPage,assertM11TimekeepingAuthority,verifyM11TimekeepingPage} from "./bo-m11-timekeeping-contract";
import type {BoContext,BoTimekeepingPage,BoTimekeepingSession} from "./bo-model";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),other=id(2),staff=id(3),actor=id(4),manager=id(5),session=id(6);
const config={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const path="/bo/workforce/timekeeping",api="/api/bo/workforce/timekeeping",q="?centerId="+center,host="bo.pinohouse.art";
function req(p:string,method="GET",headers:Record<string,string>={}){return new Request("https://"+host+p,{method,headers:{host,"sec-fetch-site":"same-origin",...headers}});}
test("PAP-2706 native Timekeeping page preserves exact grid URL grammar and legacy APIs",()=>{
 for(const p of [path,path+q,path+"?f_center="+center,path+q+"&f_mode=history&f_from=2026-12-01&f_to=2026-12-12&f_staff="+staff+"&f_status=CLOSED&page=2&size=50"])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native",p);
 for(const p of [path+"/extra",path+q+"&centerId="+center,path+q+"&f_center="+other,path+q+"&f_staff=bad",path+q+"&f_mode=admin",path+q+"&f_from=2026-02-30",path+q+"&size=500",path+q+"&page=999999",path+q+"&cameraReview=1",path+q+"&fixture=1"])assert.equal(decideM11ShellRequest(req(p),config).kind,"deny",p);
 assert.equal(decideM11ShellRequest(req(path+q,"POST"),config).kind,"deny");
 assert.equal(decideM11ShellRequest(req(path+q),{...config,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"bo");
 for(const [p,method] of [[api+q+"&workDate=2026-12-12","GET"],[api+"/centers","GET"],[api+"/"+session+"/corrections","POST"],[api+"/"+session+"/resolve-missed-checkout","POST"],[api+"/photo-evidence"+q,"GET"]])assert.equal(decideM11ShellRequest(req(p,method),config).kind,"legacy");
 const old=new URLSearchParams("f_center="+center+"&f_staff="+staff+"&page=2&f_mode=history");
 assert.equal(m11TimekeepingPage(path,old)?.centerId,center);
 const next=new URL(m11TimekeepingHref(old,other,true),"https://"+host);
 assert.equal(next.searchParams.get("centerId"),other);assert.equal(next.searchParams.get("f_center"),null);assert.equal(next.searchParams.get("f_staff"),null);assert.equal(next.searchParams.get("page"),null);assert.equal(next.searchParams.get("f_mode"),"history");
});
const scope={actorId:actor,centerId:center,canCorrect:true},principal:BoContext={userId:actor,email:"synthetic@example.invalid",staffMemberId:manager,displayName:"Synthetic",staffProfile:null,surface:"BO",entitled:true,permissionKeys:["team.bo.access","staff.timekeeping.view","staff.timekeeping.correct"]};
test("PAP-2706 scope reproof separates correction from read and rejects changed actor or Center",()=>{
 const centers=[{id:center},{id:other}];
 assert.doesNotThrow(()=>assertM11TimekeepingAuthority(principal,scope,centers,true));
 const readOnly={...principal,permissionKeys:["team.bo.access","staff.timekeeping.view"]};
 assert.doesNotThrow(()=>assertM11TimekeepingAuthority(readOnly,scope,centers));
 assert.throws(()=>assertM11TimekeepingAuthority(readOnly,scope,centers,true));
 assert.throws(()=>assertM11TimekeepingAuthority(principal,{...scope,canCorrect:false},centers,true));
 assert.throws(()=>assertM11TimekeepingAuthority({...principal,userId:other},scope,centers));
 assert.throws(()=>assertM11TimekeepingAuthority({...principal,staffMemberId:null},scope,centers));
 assert.throws(()=>assertM11TimekeepingAuthority(principal,scope,[{id:other}]));
 assert.throws(()=>assertM11TimekeepingAuthority(principal,scope,[{id:center},{id:center}]));
});
const times={checkInAt:"2026-12-12T01:00:00Z",checkOutAt:"2026-12-12T02:00:00Z",durationSeconds:3600};
const row:BoTimekeepingSession={id:session,staff:{id:staff,displayLabel:"Synthetic"},centerId:center,workDate:"2026-12-12",assignmentId:null,assignment:null,...times,status:"CLOSED",anomalyFlags:["MISSING_ASSIGNMENT"],recorded:times,effective:times,latestCorrection:null};
const page:BoTimekeepingPage={data:[row],nextCursor:null,summary:{totalSessions:1,openSessions:0,closedSessions:1}};
test("PAP-2706 native result scope is bound to Center, day, Staff and canonical pagination",()=>{
 const query={centerId:center,workDate:"2026-12-12",staffMemberId:staff,status:"CLOSED",limit:25};
 assert.equal(verifyM11TimekeepingPage(page,scope,query),page);
 for(const bad of [{...row,centerId:other},{...row,workDate:"2026-12-11"},{...row,staff:{id:other,displayLabel:"Other"}},{...row,status:"OPEN" as const}])assert.throws(()=>verifyM11TimekeepingPage({...page,data:[bad]},scope,query));
 assert.throws(()=>verifyM11TimekeepingPage({...page,data:[row,row]},scope,query));
 assert.throws(()=>verifyM11TimekeepingPage(page,scope,{...query,centerId:other}));
 assert.throws(()=>verifyM11TimekeepingPage(page,scope,{centerId:center,startDate:"2026-11-01",endDate:"2026-12-12"}));
});
test("PAP-2706 actual Timekeeping renderer preserves existing correction and missed-checkout writers, never mounts Stage camera",()=>{
 const view=readFileSync("app/bo/workforce/timekeeping/TimekeepingView.tsx","utf8"),source=readFileSync("app/bo/workforce/timekeeping/page.tsx","utf8");
 assert.match(source,/authorizeM11BoOperations/);assert.match(source,/<TimekeepingView productionScope=/);
 assert.match(view,/if\(productionScope\)\{if\(localEvidenceReview\|\|runtimeEvidence\)throw/);
 assert.match(view,/await verifyScope\(\);const result=verifyM11TimekeepingPage/);
 assert.match(view,/await verifyWrite\?\.\(\);\s*await boApi\.correctTimekeeping\(row.id, command, idempotencyKey\)/);
 assert.match(view,/await verifyWrite\?\.\(\);\s*await boApi\.resolveMissedCheckout\(row.id, command, idempotencyKey\)/);
 assert.match(view,/canCorrect=\{!productionScope\|\|productionScope.canCorrect\}/);
});
