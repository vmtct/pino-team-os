import assert from "node:assert/strict";
import test from "node:test";
import {resolveTosClassroomOpeningPath as resolve,tosClassroomOpeningPath as path,selectTosClassroomOpeningView as select,resolveTosVNextStaticPath} from "./tos-vnext-pathnames";
import type {ClassroomV4ViewModel,ScheduledClass} from "./tos-classroom-v4-view-model";
const id="019d9881-1025-7000-8000-000000000400",day="2026-11-29",center="01a208c1-8909-7aee-891b-109558e986f9";
const href="/tos/classroom/"+id+"/"+day+"/opening";
const row:ScheduledClass={id:id+":"+day,runningClassId:id,eligibleStudentIds:[],name:"Synthetic test",subject:"unknown",path:"",time:"",room:"",staff:[],expected:[]};
const model:Pick<ClassroomV4ViewModel,"centerId"|"today"|"classes">={centerId:center,today:day,classes:[row]};
test("PAP-2450 exact occurrence opening route round trip uses Core occurrence identity",()=>{
 assert.equal(path(id,day),href);
 const route=resolve(href)!;
 assert.deepEqual(route,{path:href,app:"classroom",view:"opening",runningClassId:id,localDate:day,teachingContextKey:id+":"+day});
 assert.deepEqual(select(route,center,day,model),{openingClassId:row.id});
 // A planned syntax contract must not silently extend existing ingress.
 assert.equal(resolveTosVNextStaticPath(href),null);
});
test("PAP-2450 reject synthetic, malformed, noncanonical and unsupported child paths",()=>{
 for(const bad of [href+"/",href+"?centerId="+center,href+"#photo",href.replace(id,"PAYROLL-CAMERA-MOCK-001"),href.replace(id,id.toUpperCase().replace("D","D")),href.replace(day,"2026-02-29"),href.replace(day,"2026-11-31"),href.replace(day,"2026-13-01"),href.replace(day,"2026-1-01"),href.replace("/opening","/students"),href.replace("/opening","/%6fpening"),href+"\n",href.replace(day,"../"+day)])assert.equal(resolve(bad),null,bad);
 assert.equal(path(id,"2024-02-29"),"/tos/classroom/"+id+"/2024-02-29/opening");
 assert.equal(path(id,"2023-02-29"),null);
});
test("PAP-2450 opening view requires one actual authorized same Center/day occurrence and never grants session",()=>{
 const route=resolve(href)!;
 for(const altered of [{...model,centerId:"foreign"},{...model,today:"2026-11-28"},{...model,classes:[]},{...model,classes:[row,row]},{...model,classes:[{...row,runningClassId:"foreign"}]},{...model,classes:[{...row,id:"foreign"}]}])assert.equal(select(route,center,day,altered),null);
 assert.equal(select(route,"",day,model),null);
 assert.equal(select(route,center,"2026-11-28",model),null);
 assert.equal(select({...route,teachingContextKey:"foreign"},center,day,model),null);
 assert.deepEqual(Object.keys(select(route,center,day,model)!),["openingClassId"]);
});
