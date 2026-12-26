import test from "node:test";
import assert from "node:assert/strict";
import {prepareClassDay,takeClassDay} from "./classroom-entry-window";
import {readFileSync} from "node:fs";
test("Class day handoff is single use, isolated and cleared on hide",t=>{
 const doc=Object.assign(new EventTarget(),{hidden:false});
 Object.defineProperty(globalThis,"document",{value:doc,configurable:true});
 t.after(()=>Reflect.deleteProperty(globalThis,"document"));
 let starts=0;
 const request=Promise.resolve(null as never);
 const start=()=>{starts++;return request};
 const warm=()=>prepareClassDay("staff","center","day",start);
 warm();warm();assert.equal(starts,1);
 assert.equal(takeClassDay("staff","center","day"),request);
 assert.equal(takeClassDay("staff","center","day"),undefined);
 for(const [a,b,c] of [["other","center","day"],["staff","other","day"],["staff","center","other"]]){
  warm();assert.equal(takeClassDay(a,b,c),undefined);
 }
 warm();doc.hidden=true;doc.dispatchEvent(new Event("visibilitychange"));
 assert.equal(takeClassDay("staff","center","day"),undefined);
});
test("Back precedes learner tabs and the diary editor belongs to current class only",()=>{
 const read=(name:string)=>readFileSync("app/components/tos-vnext/"+name+".tsx","utf8");
 assert.match(read("ClassroomLearner"),/aria-label="Back"[\s\S]*history\.back\(\)[\s\S]*role="tablist"/);
 assert.ok(read("ClassroomV4Presentation").includes("!missionOnlyEntry&&(currentOpening||skipConfirmed)"));
 assert.ok(read("ClassroomV4Presentation").includes("focusStudent={learner}"));
 assert.doesNotMatch(read("MissionPreparation"),/diaryEditor/);
});
