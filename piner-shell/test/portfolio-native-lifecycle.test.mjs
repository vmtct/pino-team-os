import test from "node:test";
import assert from "node:assert/strict";
import {bindNativePortfolioLifecycle} from "../src/portfolio-native-lifecycle.mjs";
import {page,statePage} from "./portfolio-page-helper.mjs";
const id=n=>"018f0000-0000-7000-8000-"+String(n).padStart(12,"0"),a=id(1),b=id(2);
const tick=()=>new Promise(resolve=>setImmediate(resolve));
function harness(space="house",tab="home"){
 let selected=a,allowed=[a,b];const chrome=new EventTarget(),slot=new EventTarget(),win=new EventTarget(),requests=[],calls=[];
 chrome.dataset={memberSession:"true"};
 chrome.querySelector=()=>({dataset:{pinerSpace:space,unifiedTab:tab}});
 chrome.querySelectorAll=()=>allowed.map(id=>({dataset:{studentId:id},getAttribute:()=>String(id===selected)}));
 slot.innerHTML="";
 const model=(key,n=30,more=false)=>page(space,key,n,more);
 const args={chrome,slot,window:win,space,tab,read:scope=>new Promise((resolve,reject)=>requests.push({...scope,resolve,reject})),bindInteractions:()=>{calls.push("bind");return()=>calls.push("dispose");}};
 return {chrome,slot,win,requests,calls,model,args,restrict(ids){allowed=ids;},select(id){selected=id;chrome.dispatchEvent(new Event("piner:select-student"));}};
}
test("PAP-2432 native events use restored selection, clear old UI, preserve renderer and reject stale result",async()=>{
 const f=harness();bindNativePortfolioLifecycle(f.args);await tick();assert.equal(f.requests[0].studentId,a);
 f.requests[0].resolve(f.model(a));await tick();assert.match(f.slot.innerHTML,/first learner/);
 f.select(b);await tick();assert.doesNotMatch(f.slot.innerHTML,/first learner/);assert.equal(f.requests[1].studentId,b);assert.deepEqual(f.calls,["bind","dispose"]);
 f.select(a);await tick();assert.equal(f.requests[1].signal.aborted,true);
 f.requests[2].resolve(f.model(a));await tick();f.requests[1].resolve(f.model(b));await tick();
 assert.match(f.slot.innerHTML,/first learner/);assert.doesNotMatch(f.slot.innerHTML,/second learner/);
});

function click(slot,selector){
 const event=new Event("click");
 Object.defineProperty(event,"target",{value:{closest:s=>s===selector?{}:null}});
 slot.dispatchEvent(event);
}
test("PAP-2432 native load-more, transient retry and disposal before each replacement",async()=>{
 const f=harness();const mount=bindNativePortfolioLifecycle(f.args);await tick();
 f.requests[0].resolve(f.model(a,30,true));await tick();
 assert.match(f.slot.innerHTML,/data-portfolio-more/);
 click(f.slot,"[data-portfolio-more]");click(f.slot,"[data-portfolio-more]");
 assert.equal(f.requests.length,2);assert.match(f.slot.innerHTML,/disabled aria-busy="true"/);
 f.requests[1].reject({kind:"transient"});await tick();
 assert.match(f.slot.innerHTML,/Thử tải tiếp/);assert.match(f.slot.innerHTML,/first learner/);
 click(f.slot,"[data-portfolio-more]");assert.deepEqual(f.requests[2].cursor,f.requests[1].cursor);
 f.requests[2].resolve(f.model(a,20));await tick();
 assert.equal((f.slot.innerHTML.match(/class="portfolio-post"/g)||[]).length,2);
 assert.deepEqual(f.calls,["bind","dispose","bind","dispose","bind","dispose","bind","dispose","bind"]);
 f.select(b);assert.doesNotMatch(f.slot.innerHTML,/first learner/);
 await tick();mount.dispose();f.requests[3].resolve(f.model(b));await tick();
 assert.doesNotMatch(f.slot.innerHTML,/second learner/);
});
test("PAP-2432 rebinding cancels old mount and removes its click/logout/pagehide handlers",async()=>{
 const f=harness(),first=bindNativePortfolioLifecycle(f.args);await tick();
 f.requests[0].resolve(f.model(a));await tick();
 const second=bindNativePortfolioLifecycle(f.args);await tick();
 assert.deepEqual(f.calls,["bind","dispose"]);
 first.dispose();assert.equal(f.requests[1].signal.aborted,false);
 click(f.slot,"[data-portfolio-retry]");assert.equal(f.requests.length,3);
 assert.equal(f.requests[1].signal.aborted,true);
 second.dispose();click(f.slot,"[data-portfolio-retry]");
 f.chrome.dispatchEvent(new Event("piner:sign-out"));f.win.dispatchEvent(new Event("pagehide"));
 f.requests[2].resolve(f.model(a));await tick();assert.equal(f.requests.length,3);
 assert.doesNotMatch(f.slot.innerHTML,/first learner/);
});
test("PAP-2432 authority refresh and back-forward cannot resurrect stale student pages",async()=>{
 const f=harness();bindNativePortfolioLifecycle(f.args);await tick();
 f.requests[0].resolve(f.model(a,30,true));await tick();
 f.restrict([b]);f.chrome.dispatchEvent(new Event("piner:authority-changed"));
 assert.doesNotMatch(f.slot.innerHTML,/first learner/);
 await tick();assert.equal(f.requests.length,1);
 f.win.dispatchEvent(new Event("popstate"));assert.doesNotMatch(f.slot.innerHTML,/first learner/);
 f.win.dispatchEvent(new Event("pagehide"));
 const restored=new Event("pageshow");Object.defineProperty(restored,"persisted",{value:true});f.win.dispatchEvent(restored);
 assert.doesNotMatch(f.slot.innerHTML,/first learner/);
});
test("PAP-2432 chrome restore runs before selection microtask and dispose fences queued selection",async()=>{
 const f=harness();const mount=bindNativePortfolioLifecycle(f.args);
 f.select(b);await tick();assert.equal(f.requests.length,1);assert.equal(f.requests[0].studentId,b);
 mount.dispose();f.requests[0].resolve(f.model(b));await tick();
 assert.doesNotMatch(f.slot.innerHTML,/second learner/);
 const g=harness(),other=bindNativePortfolioLifecycle(g.args);other.dispose();await tick();assert.equal(g.requests.length,0);
});

test("PAP-2432 initial Gallery deep link survives loading and retry; selection/denial clean it",async()=>{
 const f=harness("house","grid"),cleared=[];
 f.win.location={pathname:"/piner/house/grid",search:"?post=test&photo=1",hash:""};
 f.win.history={replaceState(...args){cleared.push(args);f.win.location.search="";}};
 bindNativePortfolioLifecycle(f.args);await tick();assert.equal(cleared.length,0);
 f.requests[0].resolve(f.model(a));await tick();assert.equal(cleared.length,0);
 f.select(b);assert.equal(cleared.length,1);await tick();
 f.chrome.dispatchEvent(new Event("piner:portfolio-retry"));assert.equal(cleared.length,1);
 f.chrome.dispatchEvent(new Event("piner:sign-out"));assert.equal(cleared.length,1);
});

test("PAP-2432 delayed reply cannot survive program change even without a host event",async()=>{
 for(const space of ["house","mytime"]){
  const f=harness(space);bindNativePortfolioLifecycle(f.args);await tick();
  f.chrome.querySelector=()=>({dataset:{pinerSpace:space==="house"?"mytime":"house",unifiedTab:"home"}});
  f.requests[0].resolve(f.model(space==="house"?a:null));await tick();
  assert.doesNotMatch(f.slot.innerHTML,/first learner|second learner/);
  assert.match(f.slot.innerHTML,/data-portfolio-state="denied"/);
 }
});
test("PAP-2432 native retry and sign-out clear content and fence delayed data",async()=>{
 const f=harness();bindNativePortfolioLifecycle(f.args);await tick();
 f.requests[0].resolve(statePage("house",a,"error"));await tick();assert.match(f.slot.innerHTML,/data-portfolio-retry/);
 f.chrome.dispatchEvent(new Event("piner:portfolio-retry"));assert.equal(f.requests[1].studentId,a);
 f.chrome.dispatchEvent(new Event("piner:sign-out"));assert.equal(f.requests[1].signal.aborted,true);
 f.requests[1].resolve(f.model(a));await tick();assert.doesNotMatch(f.slot.innerHTML,/first learner/);
});
test("PAP-2432 MyTime self, pagehide and non-admitted shell",async()=>{
 const f=harness("mytime","grid");bindNativePortfolioLifecycle(f.args);assert.equal(f.requests[0].studentId,null);
 f.win.dispatchEvent(new Event("pagehide"));f.requests[0].resolve(f.model(null));await tick();assert.doesNotMatch(f.slot.innerHTML,/second learner/);
 const g=harness();g.chrome.dataset.memberSession="false";assert.equal(bindNativePortfolioLifecycle(g.args),null);assert.equal(g.requests.length,0);
});
