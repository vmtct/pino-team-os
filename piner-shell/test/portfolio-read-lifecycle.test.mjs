import test from "node:test";
import assert from "node:assert/strict";
import {createPortfolioReadLifecycle} from "../src/portfolio-read-lifecycle.mjs";
import {page,statePage} from "./portfolio-page-helper.mjs";
const id=n=>"018f0000-0000-7000-8000-"+String(n).padStart(12,"0"),a=id(1),b=id(2);
function fixture(space="house"){
 let allowed=[a,b];const frames=[],requests=[];
 const lifecycle=createPortfolioReadLifecycle({space,authorizedStudents:()=>allowed,render:m=>frames.push(m),read:scope=>new Promise((resolve,reject)=>requests.push({...scope,resolve,reject}))});
 const ready=(key,n=30,more=false)=>page(space,key,n,more);
 return {lifecycle,frames,requests,ready,restrict:ids=>{allowed=ids;}};
}
test("PAP-2432 selection clears immediately, cancels previous and rejects late response even without cancellation support",async()=>{
 const f=fixture(),old=f.lifecycle.select(a);
 assert.equal(f.frames.at(-1).state,"loading");
 const next=f.lifecycle.select(b);
 assert.deepEqual(f.frames.at(-1),{space:"house",state:"loading",profileKey:b,posts:[]});
 assert.equal(f.requests[0].signal.aborted,true);
 f.requests[1].resolve(f.ready(b));await next;
 f.requests[0].resolve(f.ready(a));await old;
 assert.deepEqual(f.frames.at(-1),{...f.ready(b).model,pagination:"ready"});
});

test("PAP-2432 exact cursor, single flight and genuinely ordered multi-page append",async()=>{
 const f=fixture(),first=f.lifecycle.select(a);
 assert.equal(f.requests[0].cursor,null);assert.equal(f.requests[0].cache,"no-store");
 const p1=f.ready(a,30,true);f.requests[0].resolve(p1);await first;
 assert.equal(f.frames.at(-1).pagination,"hasMore");
 const second=f.lifecycle.loadMore();void f.lifecycle.loadMore();
 assert.equal(f.requests.length,2);assert.deepEqual(f.requests[1].cursor,p1.nextCursor);
 assert.equal(f.frames.at(-1).pagination,"loadingMore");
 f.requests[1].resolve(f.ready(a,20,true));await second;
 assert.deepEqual(f.frames.at(-1).posts.map(p=>p.key),[id(30),id(20)]);
 const third=f.lifecycle.loadMore();f.requests[2].resolve(f.ready(a,10));await third;
 assert.deepEqual(f.frames.at(-1).posts.map(p=>p.key),[id(30),id(20),id(10)]);
 assert.equal(f.frames.at(-1).pagination,"ready");await f.lifecycle.loadMore();assert.equal(f.requests.length,3);
});

test("PAP-2432 transient continuation keeps honest retry-more and retries exact cursor",async()=>{
 const f=fixture(),first=f.lifecycle.select(a),p1=f.ready(a,30,true);
 f.requests[0].resolve(p1);await first;
 const second=f.lifecycle.loadMore();f.requests[1].reject({kind:"transient",message:"not displayed"});await second;
 assert.equal(f.frames.at(-1).pagination,"continuationError");assert.equal(f.frames.at(-1).posts.length,1);
 const retry=f.lifecycle.loadMore();assert.deepEqual(f.requests[2].cursor,p1.nextCursor);
 f.requests[2].resolve(f.ready(a,20));await retry;assert.equal(f.frames.at(-1).posts.length,2);
});

test("PAP-2432 duplicate, repeated/regressing/invalid cursor and unsafe page clear rather than repair",async()=>{
 for(const bad of [
  ()=>page("house",a,30,true),
  ()=>page("house",a,40,true),
  ()=>{const p=page("house",a,20,true);p.nextCursor.postId=id(30);return p;},
  ()=>{const p=page("house",a,20,true);p.nextCursor.extra=true;return p;},
  ()=>{const p=page("house",a,20);p.model.posts[0].media[0].src="//public.invalid/a";return p;},
  ()=>{const p=page("house",a,20);p.model.posts[0].feedback="invented";return p;},
  ()=>page("mytime",null,20),
  ()=>page("house",b,20),
  ()=>({...statePage("house",a,"empty"),nextCursor:page("house",a,20,true).nextCursor}),
 ]){
  const f=fixture(),first=f.lifecycle.select(a);f.requests[0].resolve(f.ready(a,30,true));await first;
  const more=f.lifecycle.loadMore();f.requests[1].resolve(bad());await more;
  assert.equal(f.frames.at(-1).state,"error");assert.deepEqual(f.frames.at(-1).posts,[]);
  await f.lifecycle.loadMore();assert.equal(f.requests.length,2);
 }
});

test("PAP-2432 denied, expired and authority loss on page2 always remove earlier content",async()=>{
 for(const failure of ["denied","expired","lost","response-denied","response-expired"]){
  const f=fixture(),first=f.lifecycle.select(a);f.requests[0].resolve(f.ready(a,30,true));await first;
  const more=f.lifecycle.loadMore();
  if(failure==="lost"){f.restrict([b]);f.requests[1].reject({kind:"transient"});}
  else if(failure.startsWith("response-"))f.requests[1].resolve(statePage("house",a,failure.slice(9)));
  else f.requests[1].reject({kind:failure});
  await more;assert.equal(f.frames.at(-1).state,"denied");assert.deepEqual(f.frames.at(-1).posts,[]);
  await f.lifecycle.retry();assert.equal(f.requests.length,2);
 }
});

test("PAP-2432 delayed page2 never crosses selection, retry, suspend, dispose or program switch",async()=>{
 for(const action of ["select","retry","suspend","dispose","program"]){
  const f=fixture(),first=f.lifecycle.select(a);f.requests[0].resolve(f.ready(a,30,true));await first;
  const more=f.lifecycle.loadMore();
  if(action==="select")void f.lifecycle.select(b);
  if(action==="retry")void f.lifecycle.retry();
  if(action==="suspend")f.lifecycle.suspend();
  if(action==="dispose"||action==="program")f.lifecycle.dispose();
  assert.equal(f.requests[1].signal.aborted,true);
  if(action==="program"){
   const adult=fixture("mytime"),p=adult.lifecycle.select(null);adult.requests[0].resolve(adult.ready(null));await p;
   assert.equal(adult.frames.at(-1).profileKey,null);assert.equal(adult.requests[0].cursor,null);
  }
  f.requests[1].resolve(f.ready(a,20));await more;
  assert.equal(f.frames.at(-1).posts.length,0);
  if(action==="select"||action==="retry")assert.equal(f.requests[2].cursor,null);
 }
});

test("PAP-2432 retry fences late initial reply and accepted data cannot be mutated by port or renderer",async()=>{
 const f=fixture(),first=f.lifecycle.select(a),again=f.lifecycle.retry();
 f.requests[0].resolve(f.ready(a));await first;assert.equal(f.frames.at(-1).state,"loading");
 const p1=f.ready(a,30,true);f.requests[1].resolve(p1);await again;
 p1.model.posts[0].key=id(9);f.frames.at(-1).posts[0].key=id(8);
 const more=f.lifecycle.loadMore();f.requests[2].resolve(f.ready(a,20));await more;
 assert.deepEqual(f.frames.at(-1).posts.map(p=>p.key),[id(30),id(20)]);
});

test("PAP-2432 no profile, canonical empty and unavailable are distinct; raw failures never render",async()=>{
 const f=fixture();await f.lifecycle.select(null);
 assert.equal(f.frames.at(-1).state,"no-profile");assert.equal(f.requests.length,0);
 const first=f.lifecycle.select(a);f.requests[0].resolve(statePage("house",a,"empty"));await first;
 assert.equal(f.frames.at(-1).state,"empty");assert.equal(f.frames.at(-1).pagination,"ready");
 await f.lifecycle.loadMore();assert.equal(f.requests.length,1);
 const retry=f.lifecycle.retry();f.requests[1].reject(Error("private diagnostic"));await retry;
 assert.equal(f.frames.at(-1).state,"error");assert.doesNotMatch(JSON.stringify(f.frames),/private diagnostic/);
});
test("PAP-2432 retry same scope and sanitize errors and non-ready models",async()=>{
 const f=fixture(),first=f.lifecycle.select(a);f.requests[0].reject(Error("private data"));await first;
 assert.equal(f.frames.at(-1).state,"error");
 const again=f.lifecycle.retry();assert.equal(f.requests[1].studentId,a);
 f.requests[1].resolve(statePage("house",a,"denied"));await again;
 assert.deepEqual(f.frames.at(-1),{space:"house",state:"denied",profileKey:null,posts:[]});
});
test("PAP-2432 unknown student and lost authorized profile never render old content",async()=>{
 const f=fixture();await f.lifecycle.select(id(9));assert.equal(f.requests.length,0);assert.equal(f.frames.at(-1).state,"denied");
 const pending=f.lifecycle.select(a);f.restrict([b]);f.requests[0].resolve(f.ready(a));await pending;
 assert.equal(f.frames.at(-1).state,"denied");assert.deepEqual(f.frames.at(-1).posts,[]);
 await f.lifecycle.retry();assert.equal(f.requests.length,1);
});
test("PAP-2432 profile and program mismatch fail closed",async()=>{
 const f=fixture(),one=f.lifecycle.select(a);f.requests[0].resolve(f.ready(b));await one;assert.equal(f.frames.at(-1).state,"error");
 const two=f.lifecycle.retry();f.requests[1].resolve(page("mytime",null));await two;assert.equal(f.frames.at(-1).state,"error");
});
test("PAP-2432 MyTime self-only and logout/pagehide cancels all late data",async()=>{
 const f=fixture("mytime");await f.lifecycle.select(a);assert.equal(f.requests.length,0);assert.equal(f.frames.at(-1).state,"denied");
 const p=f.lifecycle.select(null);assert.equal(f.requests[0].studentId,null);f.lifecycle.invalidate();assert.equal(f.requests[0].signal.aborted,true);
 f.requests[0].resolve(f.ready(null));await p;
 await f.lifecycle.select(null);await f.lifecycle.retry();
 assert.equal(f.requests.length,1);assert.deepEqual(f.frames.at(-1),{space:"mytime",state:"denied",profileKey:null,posts:[]});
});
