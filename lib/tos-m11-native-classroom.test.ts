import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {M11_TOS_SHIFT_HEADER as marker,M11_TOS_SHIFT_FLAG,M11_TOS_CLASSROOM_READ_FLAG,encodeM11TosShiftScope,createM11TosShiftFetch,decideM11TosShiftIngress} from "./tos-m11-native-shift";
import {guardM11TosShiftFacade,type M11TosShiftFacadeEnv} from "./tos-m11-native-shift.server";
import {createM11ClassroomReadPorts} from "./tos-m11-native-classroom-ports";
import {validM11ClassroomDay} from "./tos-m11-native-classroom";
import {readMissionAssignmentTab} from "./tos-mission-assignment-tab-read";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
const uuid=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={actorId:uuid(1),staffId:uuid(2),centerId:uuid(3)},other=uuid(4),runningClassId=uuid(5),studentId=uuid(6),pathKey=uuid(7),diaryId=uuid(8),missionId=uuid(9),receipt=uuid(10),asset=uuid(11);
const host="tos.pinohouse.art",origin="https://"+host,root="/api/tos-learning/",day="2026-12-11",dateQ="?centerId="+scope.centerId+"&localDate="+day,occ={centerId:scope.centerId,runningClassId,localDate:day},teachingContextKey=runningClassId+":"+day,assignment={...occ,studentId,teachingContextKey};
const dpath=root+"learning/path-diaries",mpath=root+"learning/mission-assignments",opening="/api/workforce/class-opening",occQ="?"+new URLSearchParams(occ),assignmentQ="?"+new URLSearchParams(assignment);
const baseEnv={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",TOS_PRODUCTION_ADMISSION:"m11-shell-only-v1",TOS_PRODUCTION_NATIVE_BE:M11_TOS_SHIFT_FLAG};
const env={...baseEnv,TOS_PRODUCTION_CLASSROOM_READS:M11_TOS_CLASSROOM_READ_FLAG};
const context={userId:scope.actorId,staffMemberId:scope.staffId,founderMode:false,centers:[{id:scope.centerId,displayName:"Synthetic",key:"QA",timeZone:"Asia/Ho_Chi_Minh"}],termWeeks:[]};
const occurrence={runningClassId,teachingContextKey,operationalName:"Synthetic Class",pathDisplayName:"Synthetic Path",occurrence:{occurrenceKey:teachingContextKey,pathProgramId:pathKey,localDate:day,status:"PROJECTED",localInterval:null},roster:[{studentProfileId:studentId,studentDisplayName:"Synthetic Student",status:"CANDIDATE",planned:true,includedManually:false,inclusionId:null,expectedSources:[]}],rosterCoverage:"ENROLLMENTS_AND_GRACE_ONLY"};
const today={centerId:scope.centerId,localDate:day,timeZone:"Asia/Ho_Chi_Minh",occurrences:[occurrence],suppressed:[],diagnostics:[]};
const diary={id:diaryId,studentId,centerId:scope.centerId,runningClassId,teachingContextKey,pathKey,status:"REGISTERED",version:1,interest:3,notes:"Synthetic observation",difficulty:null,registeredAt:day+"T08:00:00Z"};
const links=[{id:uuid(12),diaryId,missionId,missionCode:"SYN",missionName:"Synthetic Mission",missionStatus:"ACTIVE",assignmentId:null,linkedAt:day+"T08:00:00Z",linkedByUserId:scope.actorId}];
function req(path:string,method="GET",headers:Record<string,string>={}){return new Request(origin+path,{method,headers:{host,origin,"sec-fetch-site":"same-origin",[marker]:encodeM11TosShiftScope(scope),cookie:"pino_staff_password_session=synthetic",...headers}});}
test("PAP-2706 Classroom exact native reads default OFF; no writer, cross-Center or arbitrary evidence aperture",()=>{
 const paths=[root+"classroom/day"+dateQ,root+"sessions/day"+dateQ,dpath+occQ+"&pathKey="+pathKey,dpath+"/"+diaryId+"/mission-links?centerId="+scope.centerId,mpath+assignmentQ+"&status=ASSIGNED&limit=100&offset=0",opening+occQ,opening+"/photo"+occQ+"&openingReceiptId="+receipt+"&assetId="+asset];
 for(const p of paths){assert.equal(decideM11ShellRequest(req(p),baseEnv).kind,"deny");assert.equal(decideM11ShellRequest(req(p),env).kind,"tos-native-api",p);}
 for(const r of [req(root+"classroom/day?centerId="+other+"&localDate="+day),req(root+"classroom/day"+dateQ+"&localDate="+day),req(root+"classroom/day?centerId="+scope.centerId+"&localDate=2026-02-31"),req(dpath+occQ),req(dpath+"/"+diaryId+"/evidence?centerId="+scope.centerId),req(mpath+assignmentQ+"&limit=101"),req(mpath+assignmentQ.replace(encodeURIComponent(teachingContextKey),encodeURIComponent(other+":"+day))),req(mpath,"POST"),req(dpath,"POST"),req(opening,"POST"),req(opening+"/append","POST"),req(opening+"/photo"+occQ+"&assetId="+asset),req(root+"classroom/roster-inclusions","POST"),req(root+"classroom/day"+dateQ,"GET",{origin:"https://evil.invalid"})])assert.equal(decideM11TosShiftIngress(r,env)?.kind,"deny",r.url);
});
test("PAP-2706 Classroom BFF requires actual Staff identity and Center before native Core read",async()=>{
 let actor:unknown=context;const calls:unknown[]=[];
 const e:M11TosShiftFacadeEnv={...env,PINO_WORKFORCE_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic");calls.push(r);return {status:200,requestId:"synthetic",body:{data:actor}};}}};
 const auth={kind:"password" as const,token:"synthetic"},body={centerId:scope.centerId,localDate:day},path=root+"classroom/day";
 assert.equal(await guardM11TosShiftFacade(req(path+dateQ),e,auth,body,path),null);
 assert.deepEqual(calls,[{method:"GET",path:"/context"}]);
 actor={...context,staffMemberId:other};assert.equal((await guardM11TosShiftFacade(req(path+dateQ),e,auth,body,path))?.status,401);
 const n=calls.length;assert.equal((await guardM11TosShiftFacade(req(path+dateQ),e,{kind:"support",token:"synthetic"},body,path))?.status,401);
 assert.equal((await guardM11TosShiftFacade(req(path+dateQ),e,auth,{...body,centerId:other},path))?.status,400);
 assert.equal(calls.length,n);
 assert.equal(validM11ClassroomDay(today,scope.centerId,day),true);
 assert.equal(validM11ClassroomDay({...today,centerId:other},scope.centerId,day),false);
 assert.equal(validM11ClassroomDay({...today,occurrences:[occurrence,occurrence]},scope.centerId,day),false);
 assert.equal(validM11ClassroomDay({...today,occurrences:[{...occurrence,roster:[...occurrence.roster,...occurrence.roster]}]},scope.centerId,day),false);
});
test("PAP-2706 native read ports preserve original roster, Diary link, Mission tab and private opening reads",async()=>{
 let actor=context;const calls:string[]=[];
 const fetcher:typeof fetch=async(input,init)=>{const u=new URL(String(input),origin),p=u.pathname;calls.push(p);assert.equal(new Headers(init?.headers).get(marker),encodeM11TosShiftScope(scope));assert.equal(init?.redirect,"error");assert.equal(init?.method??"GET","GET");
  if(p==="/api/workforce/context")return Response.json({data:actor});
  if(p===root+"classroom/day")return Response.json({data:today});
  if(p===dpath)return Response.json({data:{centerId:scope.centerId,localDate:day,teachingContextKey,diaries:[diary]}});
  if(p===dpath+"/"+diaryId+"/mission-links")return Response.json({data:links});
  if(p===mpath)return Response.json({data:[]});
  if(p===opening)return Response.json({data:{...occ,state:"NOT_OPENED",receipt:null,history:[],canConfirm:true,canAppend:false}});
  if(p===opening+"/photo")return Response.json({data:{mimeType:"image/png",base64:"AAAA"}});
  throw Error("unexpected "+p);
 };
 const ports=createM11ClassroomReadPorts(scope,fetcher);
 const model=await ports.load(scope.centerId,day,"Synthetic");
 assert.equal(model.classes[0]?.id,teachingContextKey);assert.deepEqual(model.data.participants[teachingContextKey],[studentId]);assert.equal(model.data.diaries[0]?.id,diaryId);assert.equal(model.data.diaries[0]?.link,"VERIFIED");assert.equal(model.data.diaries[0]?.missions[0]?.name,"Synthetic Mission");
 const mission=await readMissionAssignmentTab({...occ,teachingContextKey},ports.missionRead);assert.equal(mission.state,"EMPTY");assert.equal(mission.groups[0]?.studentId,studentId);
 assert.equal((await ports.opening(occ)).opening,null);assert.equal(await ports.photo(occ,receipt,asset),"data:image/png;base64,AAAA");
 const n=calls.length;await assert.rejects(ports.load(other,day,"Synthetic"));await assert.rejects(ports.missionRead.assignments.create({...assignment,missionId},"synthetic"));assert.equal(calls.length,n);
 const raw=createM11TosShiftFetch(scope,fetcher,false,false,true);await assert.rejects(raw(opening,{method:"POST",body:JSON.stringify(occ)}));assert.equal(calls.length,n);
 actor={...context,staffMemberId:other};await assert.rejects(ports.load(scope.centerId,day,"Synthetic"));
});
test("PAP-2706 native Classroom mounts canonical three tabs, no false opening/skip or Staging writer",()=>{
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8"),ui=readFileSync("app/components/tos-vnext/TosVNextClassroom.tsx","utf8"),pres=readFileSync("app/components/tos-vnext/ClassroomV4Presentation.tsx","utf8"),mission=readFileSync("app/components/tos-vnext/MissionAssignmentTab.tsx","utf8");
 assert.match(page,/route.app==="classroom"&&nativeTosClassroomReadsEnabled/);assert.match(ui,/nativeRead={nativeRead} readOnly={readOnly\|\|!!nativeRead}/);assert.match(pres,/NATIVE_CLASSROOM_READ_ONLY_REQUIRED/);assert.match(pres,/if\(nativeRead\|\|data.openings\[s.id\]\)/);assert.match(pres,/if\(nativeRead\)return;if\(!opening/);assert.match(pres,/nativeRead={nativeRead\?\.missionRead}/);assert.match(mission,/const canWrite=!!pathProgramId&&!nativeRead&&!readOnly/);
});
