import test from "node:test";
import assert from "node:assert/strict";
import {NextRequest} from "next/server";
import {middleware} from "../middleware";
import {decideHostBoundary,requiresTosStaffSession} from "./host-boundary";
import {safeTosStagingReturnTo} from "./tos-staging-return-to";
const host="tos.staging.pinohouse.art",id="019a0000-0000-7000-8000-000000000001",root="/api/tos-learning/learning/staff-mission-";
test("exact canonical Training pages require session and preserve Center on cold login",()=>{
 for(const tab of ["progress","certificates"]){
  const path="/tos/training/"+tab,href=path+"?centerId="+id;
  for(const method of ["GET","HEAD"])assert.deepEqual(decideHostBoundary(host,path,method),{action:"next"});
  for(const method of ["POST","PATCH","PUT","DELETE","OPTIONS"])assert.deepEqual(decideHostBoundary(host,path,method),{action:"not_found"});
  for(const other of ["tos.pinohouse.art","bo.staging.pinohouse.art","ho.staging.pinohouse.art","pino-team-os-staging.minhtri-van42.workers.dev","localhost"])assert.deepEqual(decideHostBoundary(other,path),{action:"not_found"});
  assert.equal(requiresTosStaffSession(host,path),true);
  assert.equal(safeTosStagingReturnTo(href),href);
  const response=middleware(new NextRequest("https://"+host+href));
  assert.equal(response.status,307);
  assert.equal(new URL(response.headers.get("location")!).searchParams.get("returnTo"),href);
  assert.notEqual(middleware(new NextRequest("https://"+host+href,{headers:{cookie:"pino_staff_password_session=synthetic"}})).status,307);
 }
 for(const path of ["/tos/training","/tos/training/unknown","/tos/training/progress/","/tos/Training/progress"])assert.deepEqual(decideHostBoundary(host,path),{action:"not_found"});
 assert.equal(safeTosStagingReturnTo("/tos/training/progress?centerId="+id+"&centerId="+id),null);
});
test("Staff Mission API perimeter blocks wrong host, methods and lifecycle mutations",()=>{
 for(const [path,method] of [["catalog","GET"],["assignments","GET"],["assignments","POST"],["assignments/"+id,"GET"],["assignments/"+id+"/cancel","POST"]]){
  assert.deepEqual(decideHostBoundary(host,root+path,method),{action:"next"});
  for(const other of ["tos.pinohouse.art","bo.staging.pinohouse.art","ho.staging.pinohouse.art","localhost"])assert.deepEqual(decideHostBoundary(other,root+path,method),{action:"not_found"});
 }
 for(const [path,method] of [["catalog","POST"],["assignments/"+id+"/complete","POST"],["assignments/"+id+"/reopen","POST"],["assignments/"+id+"/cancel","GET"],["assignments","DELETE"]])assert.deepEqual(decideHostBoundary(host,root+path,method),{action:"not_found"});
});
