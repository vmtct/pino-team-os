import test from "node:test";
import assert from "node:assert/strict";
import {lessonHandoff} from "./pap2917-lesson-handoff";
test("PAP-2917 Mission Pathway handoff is single-use and rejects drift and hidden pages",async t=>{
 const doc=Object.assign(new EventTarget(),{hidden:false});
 Object.defineProperty(globalThis,"document",{value:doc,configurable:true});
 t.after(()=>Reflect.deleteProperty(globalThis,"document"));
 const h=lessonHandoff();
 const ref={centerId:"c",localDate:"day",runningClassId:"class",teachingContextKey:"class:day",missionId:"m",name:"title",studentId:"s",assignmentId:"a"};
 const start=()=>h.start(ref,1,async()=>({title:"Test",sections:{}}));
 for(const k of ["studentId","assignmentId","centerId","missionId","localDate","teachingContextKey","runningClassId"]){
  start();assert.equal(h.take({...ref,[k]:"other"},1),undefined);
 }
 start();assert.equal(h.take(ref,2),undefined);
 start();assert.equal((await h.take(ref,1))?.title,"Test");assert.equal(h.take(ref,1),undefined);
 start();doc.hidden=true;doc.dispatchEvent(new Event("visibilitychange"));assert.equal(h.take(ref,1),undefined);
});
