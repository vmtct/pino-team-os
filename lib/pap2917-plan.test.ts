import test from "node:test";
import assert from "node:assert/strict";
import {validPlan} from "./pap2917-plan";
test("PAP-2917 Mission Pathway preserves distinct preview lessons with no runtime code",()=>{
 const stages=[2,1,1,1,1].map((n,i)=>({id:String(i),name:"Stage",notes:"Goal",optional:false,role:"Practice",order:"Free",units:i===4?4:2,
 lessons:Array.from({length:n},(_,j)=>({id:i+"-"+j,name:"Lesson",sessions:i===4?4:2/n,code:i===0?"AC-FIX-VER-CHR-M1-0"+(j+2):null}))}));
 const p={schema:1,code:"J02-C1-R6",specialty:"J02-C1",notes:"Overview",revision:3,title:"Pilot",stages};
 assert.ok(validPlan(p));
 assert.equal(validPlan({...p,specialty:"other"}),true);
 assert.equal(validPlan({...p,stages:stages.slice(1)}),true);
 assert.equal(validPlan({...p,stages:[]}),false);
 assert.equal(validPlan({...p,specialty:""}),false);
 stages[4].units=1;
 assert.equal(validPlan(p),false);
});
