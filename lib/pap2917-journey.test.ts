import assert from "node:assert/strict";
import test from "node:test";
import {readJourney} from "./pap2917-journey";

test("PAP-2917 Mission Pathway reads both assignments without writing or inferring a result",async()=>{
 const id=(n:number)=>"01900000-0000-7000-8000-00000000000"+n;
 const centerId=id(1),studentId=id(2),runningClassId=id(3),localDate="2026-12-26";
 const scope={centerId,studentId,runningClassId,localDate,teachingContextKey:runningClassId+":"+localDate};
 const rows=[1,2].map(stage=>{
  const missionId=id(3+stage),code="AC-FIX-VER-CHR-M1-0"+(stage+1);
  return {id:id(stage+5),centerId,studentId,status:"ASSIGNED",missionId,missionCodeSnapshot:code,missionNameSnapshot:"Test",version:1,
    contextKey:runningClassId+":"+(stage===1?localDate:"2026-12-29"),pathway:{stage,stageCount:2,missionId,code,specialtyCode:"J02-C1",goal:"Goal",title:"Pilot"}};
 });
 const old=globalThis.fetch;
 let blocked=false,conflict=false;
 globalThis.fetch=async (input,opts)=>{
  assert.equal(opts?.method,"GET");
  const url=new URL(String(input),"https://test.invalid"),date=url.searchParams.get("localDate");
  if(url.pathname.includes("classroom/day"))return Response.json({data:{centerId,localDate:date,occurrences:[{
    runningClassId,teachingContextKey:runningClassId+":"+date,occurrence:{localDate:date,pathProgramId:id(8),status:"PROJECTED"},
    roster:[{studentProfileId:studentId,status:conflict?"CONFLICT":"CANDIDATE"}]
  }]}});
  if(url.pathname.endsWith("/completion"))return blocked?new Response(null,{status:403}):Response.json({data:{
    assignmentId:date===localDate?id(6):id(7),centerId,assignmentStatus:"ASSIGNED",executionStatus:"IN_PROGRESS",executionVersion:0,updatedAt:null,updatedByUserId:null}});
  return Response.json({data:rows.map(r=>r.contextKey.endsWith(":"+date)?r:{...r,pathway:undefined})});
 };
 const read=()=>readJourney(scope,rows.map(x=>x.missionCodeSnapshot),new AbortController().signal);
 try{
  assert.deepEqual((await read()).map(r=>[r.date,r.current,r.done]),[[localDate,true,false],["2026-12-29",false,false]]);
  blocked=true;
  assert.deepEqual((await read()).map(r=>r.done),[null,null]);
  conflict=true;
  await assert.rejects(read);
  conflict=false;
  rows[1]!.studentId=id(9);
  await assert.rejects(read);
 }finally{globalThis.fetch=old}
});
