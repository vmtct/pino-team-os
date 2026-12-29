import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {assignmentPresentation,saveVerifiedAssignment} from "./checklist-assignment-runtime";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={centerId:id(1),runningClassId:id(2)},a=id(3),b=id(4);
const catalog=[{itemId:a,label:"Desk",mode:"CHECK" as const,status:"PUBLISHED" as const,version:1},{itemId:b,label:"Tools",mode:"CHECK_PHOTO" as const,status:"PUBLISHED" as const,version:2}];
const prior={assignment:{...scope,version:1,itemIds:[a]},catalog};
const saved={...scope,version:2,itemIds:[b,a]},next={assignment:saved,catalog};
test("PAP-2439 actual configuration projects only verified rows with original catalog versions",()=>{
 const view=assignmentPresentation(prior,scope);
 assert.deepEqual(view.assignment,{classId:scope.runningClassId,version:1,itemIds:[a]});
 assert.deepEqual(view.catalog.map(r=>[r.id,r.version]),[[a,1],[b,2]]);
 assert.throws(()=>assignmentPresentation(prior,{...scope,centerId:id(5)}),/UNVERIFIED/);
});
test("PAP-2439 assignment save requires ordered CAS and uses atomic Core write receipt without extra read",async()=>{
 const signal=new AbortController().signal,steps:string[]=[];
 const result=await saveVerifiedAssignment(scope,prior,[b,a],{save:async(cmd,s)=>{assert.equal(s,signal);assert.equal(cmd.body.expectedVersion,1);assert.deepEqual(cmd.body.itemIds,[b,a]);assert.deepEqual(cmd.resource,{centerId:scope.centerId});steps.push("write");return saved;},read:async()=>{throw Error("unexpected read");}},signal);
 assert.deepEqual(steps,["write"]);assert.deepEqual(result.assignment,saved);assert.deepEqual(result.catalog,catalog);assert.deepEqual(prior.assignment.itemIds,[a]);
});
test("PAP-2439 invalid, stale and aborted assignment never become optimistic rows",async()=>{
 const signal=new AbortController().signal;
 await assert.rejects(saveVerifiedAssignment(scope,prior,[b,a],{save:async()=>({...saved,itemIds:[a,b]}),read:async()=>{throw Error("unexpected read");}},signal),/UNVERIFIED/);
 await assert.rejects(saveVerifiedAssignment(scope,prior,[b,a],{save:async()=>({...saved,version:3}),read:async()=>{throw Error("unexpected read");}},signal),/UNVERIFIED/);
 const c=new AbortController();c.abort();
 await assert.rejects(saveVerifiedAssignment(scope,prior,[b,a],{save:async()=>{throw Error("unexpected write");},read:async()=>next},c.signal),/abort/i);
 assert.equal(prior.assignment.version,1);
});
test("PAP-2439 accepted BO layout has one shared controlled renderer, guarded callbacks and sample-only label",()=>{
 const source=readFileSync("app/bo/running-classes/RunningClassChecklistTab.tsx","utf8");
 assert.match(source,/<RunningClassChecklistFields assignment=\{assignment\} catalog=\{review.catalog\} sample writable/);
 assert.match(source,/export function RunningClassChecklistFields/);
 assert.match(source,/if\(disabled\|\|pending.current\)return/);
 assert.match(source,/disabled=\{disabled\|\|rows.length<2\}/);
 assert.match(source,/disabled=\{disabled\|\|!selected\}/);
 assert.match(source,/header:"Thao tác",width:"1%",sticky:true/);
 assert.match(source,/sample\?"M1 · Dữ liệu mô phỏng. ":""/);
});

test("PAP-2439 runtime assignment uses verified callback, aborts stale scope, requires refresh after uncertain write",()=>{
 const source=readFileSync("app/bo/running-classes/RunningClassChecklistTab.tsx","utf8");
 assert.match(source,/export function RuntimeRunningClassChecklistTab/);
 assert.match(source,/key=\{JSON.stringify\(\[props.scope,props.refreshEpoch,verified,props.writable\]\)\}/);
 assert.match(source,/controller.abort\(\);lifecycle.current=null/);
 assert.match(source,/!writable\|\|blocked\|\|lock.current/);
 assert.match(source,/await saveVerifiedAssignment\(scope,current,ids,ports,signal\)/);
 assert.match(source,/signal.throwIfAborted\(\);\s*setCurrent\(verified\);onVerified\(verified\)/);
 assert.match(source,/setBlocked\(true\)/);
});

test("PAP-2439 combobox exposes only visible live options, stable unique IDs and a clamped keyboard selection",()=>{
 const source=readFileSync("app/bo/running-classes/RunningClassChecklistTab.tsx","utf8");
 assert.match(source,/const inputId=useId\(\)\+"-checklist-item"/);
 assert.match(source,/const listId=inputId\+"-options"/);
 assert.match(source,/htmlFor=\{inputId\}/);
 assert.match(source,/id=\{inputId\}.*role="combobox"/);
 assert.match(source,/const visible=open&&!selected&&!disabled/);
 assert.match(source,/aria-expanded=\{visible\} aria-controls=\{visible\?listId:undefined\}/);
 assert.match(source,/const activeIndex=Math.min\(active,Math.max\(0,results.length-1\)\)/);
 assert.match(source,/aria-activedescendant=\{visible&&results.length\?listId\+"-"\+activeIndex:undefined\}/);
 assert.match(source,/\{visible&&<div id=\{listId\} role="listbox"/);
 assert.match(source,/role="option" tabIndex=\{-1\} aria-selected=\{activeIndex===index\}/);
 assert.match(source,/setActive\(\(activeIndex\+1\)%results.length\)/);
 assert.match(source,/setActive\(\(activeIndex\+results.length-1\)%results.length\)/);
 assert.match(source,/choose\(results\[activeIndex\]!\)/);
});
