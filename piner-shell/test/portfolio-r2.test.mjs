import test from "node:test";
import assert from "node:assert/strict";
import {createPortfolioReadLifecycle} from "../src/portfolio-read-lifecycle.mjs";
import {bindNativePortfolioLifecycle} from "../src/portfolio-native-lifecycle.mjs";
import {bindPortfolioInteractions} from "../src/portfolio-client.mjs";
import {projectPortfolioPage,validatePortfolioReadPage} from "../src/portfolio-read-model.mjs";
import {renderPortfolio} from "../src/portfolio-view.mjs";
import {page,statePage,id,mediaLink} from "./portfolio-page-helper.mjs";
import {dom,emit,tick} from "./portfolio-dom-helper.mjs";
const a=id(1),b=id(2),post=id(90);
const mounted=async(options={})=>{const f=dom({studentId:a,otherId:b,...options});f.mount=bindNativePortfolioLifecycle(f.args);await tick();return f;};
const resolvePage=async(f,n=30,more=true,photos=2)=>{f.requests.at(-1).resolve(page(f.args.space,a,n,more,photos));await tick();};
const linked=(tab="grid")=>({tab,query:"?post="+post+"&photo=2"});

test("R4 actual off-page Gallery arrows retain enabled focus and move boundary focus to Close",async()=>{
 const f=await mounted({tab:"grid",query:"?post="+post+"&photo=1"});await resolvePage(f);
 f.details[0].resolve(page("house",a,90,false,3));await tick();
 const viewer=()=>f.slot.querySelector('[data-portfolio-viewer="'+post+'"]');
 for(const [kind,photo,boundary] of [["next",2,false],["next",3,true],["prev",2,false],["prev",1,true]]){
  const arrow=viewer().querySelector("[data-portfolio-"+kind+"]");assert.equal(arrow.disabled,false);arrow.focus();
  emit(arrow,"click",{},true);await tick();
  assert.equal(viewer().open,true);assert.equal(viewer().querySelectorAll("[data-portfolio-slide]")[photo-1].hidden,false);
  assert.equal(f.win.location.search,"?post="+post+"&photo="+photo);
  assert.equal(f.doc.activeElement,viewer().querySelector("[data-portfolio-"+(boundary?"close":kind)+"]"));
  assert.equal(f.details.length,1);assert.equal(f.requests.length,1);
 }
 assert.deepEqual(f.history,["replace","replace","replace","replace"]);
 emit(viewer().querySelector("[data-portfolio-close]"),"click",{},true);await tick();
 assert.equal(viewer(),null);assert.equal(f.win.location.search,"");assert.equal(f.slot.querySelectorAll("[data-portfolio-open]").length,2);
 assert.equal(f.details.length,1);assert.equal(f.requests.length,1);f.mount.dispose();
});

test("R4 direct-link loaded Gallery close restores its existing Grid opener through query cleanup",async()=>{
 const f=await mounted({tab:"grid",query:"?post="+id(30)+"&photo=2"});await resolvePage(f,30,true,3);
 const dialog=f.slot.querySelector('[data-portfolio-viewer="'+id(30)+'"]');assert.equal(dialog.open,true);
 emit(dialog.querySelector("[data-portfolio-close]"),"click",{},true);await tick();
 const opener=f.slot.querySelector('[data-portfolio-open="'+id(30)+'"]');assert.ok(opener);
 assert.equal(f.doc.activeElement,opener);assert.equal(f.slot.querySelector("dialog").open,undefined);
 assert.equal(f.win.location.search,"");assert.deepEqual(f.history,["replace"]);assert.equal(f.details.length,0);assert.equal(f.requests.length,1);f.mount.dispose();
});

test("R4 real popstate focuses the new Gallery target rather than old dialog or background",async()=>{
 for(const origin of ["dialog","background"]){
  const f=await mounted({tab:"grid",query:"?post="+id(30)+"&photo=1"});await resolvePage(f,30,true,3);
  const old=f.slot.querySelector('[data-portfolio-viewer="'+id(30)+'"]');
  const previous=origin==="dialog"?old.querySelector("[data-portfolio-next]"):f.slot.querySelector("[data-portfolio-open]");previous.focus();
  f.navigate("?post="+post+"&photo=2");await tick();f.details[0].resolve(page("house",a,90,false,3));await tick();
  const dialog=f.slot.querySelector('[data-portfolio-viewer="'+post+'"]');assert.equal(dialog.open,true);
  assert.equal(f.doc.activeElement,dialog.querySelector("[data-portfolio-close]"));assert.notEqual(f.doc.activeElement,previous);
  assert.equal(f.slot.querySelector('[data-portfolio-viewer="'+id(30)+'"]').open,undefined);
  assert.equal(dialog.querySelectorAll("[data-portfolio-slide]")[1].hidden,false);assert.equal(f.details.length,1);assert.deepEqual(f.history,[]);f.mount.dispose();
 }
});

test("R4 binder snapshots never focus background or inactive controls under a different modal",async()=>{
 for(const focus of [{kind:"open",postId:id(30),index:"0"},{kind:"next",postId:id(30)}]){
  const f=dom({studentId:a,otherId:b,tab:"grid",query:"?post="+post+"&photo=1"});
  const model=page("house",a,30,false,3).model;model.posts.push(page("house",a,90,false,3).model.posts[0]);
  f.slot.innerHTML=renderPortfolio("house","grid",model);
  const dispose=bindPortfolioInteractions({root:f.slot.querySelector(".portfolio"),chrome:f.chrome,window:f.win,snapshot:{feeds:[],focus}});await tick();
  const dialog=f.slot.querySelector('[data-portfolio-viewer="'+post+'"]');assert.equal(dialog.open,true);
  assert.equal(f.doc.activeElement,dialog.querySelector("[data-portfolio-close]"));dispose();
 }
});

for(const [name,authority] of [["lost",()=>[]],["malformed",()=>[a,null]],["non-array",()=>null],["throwing",()=>{throw Error("authority");}]]){
 test("R3 setTarget checks "+name+" authority before unchanged/same-post/new/clear fast paths",async()=>{
  for(const phase of ["inline","pending","ready"]){
   for(const change of ["unchanged","photo","post","clear"]){
    let valid=true;const frames=[],details=[],requests=[];
    const life=createPortfolioReadLifecycle({space:"house",authorizedStudents:()=>valid?[a]:authority(),render:m=>frames.push(m),read:s=>new Promise(resolve=>requests.push({...s,resolve})),readDetail:s=>new Promise(resolve=>details.push({...s,resolve}))});
    const first=life.select(a);requests[0].resolve(page("house",a,30,true,3));await first;
    const key=phase==="inline"?id(30):post;
    const pending=life.setTarget({postId:key,photo:1});
    if(phase==="ready"){details[0].resolve(page("house",a,90,false,3));await pending;}
    const more=life.loadMore();valid=false;
    await life.setTarget(change==="clear"?null:{postId:change==="post"?id(80):key,photo:change==="photo"?2:1});
    assert.equal(frames.at(-1).state,"denied",phase+"/"+change);assert.deepEqual(frames.at(-1).posts,[]);assert.equal(frames.at(-1).detail,undefined);
    assert.equal(requests[1].signal.aborted,true);if(phase==="pending")assert.equal(details[0].signal.aborted,true);
    const count=frames.length;requests[1].resolve(page("house",a,20));await more;
    if(phase==="pending"){details[0].resolve(page("house",a,90,false,3));await pending;}
    assert.equal(frames.length,count);assert.equal(requests.length,2);life.dispose();
   }
  }
 });
}

test("R3 loaded target bounds discard only navigation and retain ordered pages/cursor",async()=>{
 const frames=[],invalid=[],requests=[];
 const life=createPortfolioReadLifecycle({space:"house",authorizedStudents:()=>[a],render:m=>frames.push(m),onInvalidTarget:()=>invalid.push("invalid"),read:s=>new Promise(resolve=>requests.push({...s,resolve}))});
 const first=life.select(a);requests[0].resolve(page("house",a,30,true));await first;
 await life.setTarget({postId:id(30),photo:5});assert.deepEqual(invalid,["invalid"]);assert.equal(frames.at(-1).state,"ready");assert.equal(frames.at(-1).detail,undefined);
 await life.setTarget({postId:id(30),photo:1});assert.equal(frames.at(-1).detail.state,"inline");
 await life.setTarget({postId:id(30),photo:2});assert.equal(invalid.length,2);assert.equal(frames.at(-1).detail,undefined);
 const more=life.loadMore();assert.deepEqual(requests[1].cursor,page("house",a,30,true).nextCursor);requests[1].resolve(page("house",a,20));await more;
 assert.deepEqual(frames.at(-1).posts.map(p=>p.key),[id(30),id(20)]);life.dispose();
});

test("R3 unchanged null target still rechecks authority and fences an initial page",async()=>{
 let allowed=[a];const frames=[],requests=[];
 const life=createPortfolioReadLifecycle({space:"house",authorizedStudents:()=>allowed,render:m=>frames.push(m),read:s=>new Promise(resolve=>requests.push({...s,resolve}))});
 const pending=life.select(a);allowed=[];life.setTarget(null);
 assert.equal(frames.at(-1).state,"denied");assert.equal(requests[0].signal.aborted,true);
 requests[0].resolve(page("house",a));await pending;assert.equal(frames.at(-1).state,"denied");assert.deepEqual(frames.at(-1).posts,[]);life.dispose();
});

test("R3 known inline/ready and arriving detail bounds clear native query once and restore Feed interaction",async()=>{
 for(const phase of ["initial-inline","inline","arrival","ready","pending-latest"]){
  for(const tab of ["home","grid"]){
   const f=await mounted({tab,query:phase==="initial-inline"?"?post="+id(30)+"&photo=5":""});await resolvePage(f,30,true,2);
   if(phase!=="initial-inline"){
    if(tab==="home")f.click('[data-feed-step="1"]');
    f.navigate("?post="+(phase==="inline"?id(30):post)+"&photo="+(phase==="arrival"?5:1));await tick();
    if(phase==="ready"){f.details[0].resolve(page("house",a,90,false,2));await tick();}
    if(phase!=="arrival")f.navigate("?post="+(phase==="inline"?id(30):post)+"&photo=5");
    if(["arrival","pending-latest"].includes(phase)){f.details[0].resolve(page("house",a,90,false,2));await tick();}
   }
   await tick();assert.equal(f.win.location.search,"",phase+"/"+tab);assert.deepEqual(f.history,["replace"]);
   assert.equal(f.slot.querySelector('[data-portfolio-viewer="'+post+'"]'),null);assert.equal(f.slot.querySelectorAll(".portfolio-post").length,tab==="home"?1:0);
   if(tab==="home"&&phase!=="initial-inline")assert.equal(f.slot.querySelectorAll("[data-feed-slide]")[phase==="inline"?0:1].hidden,false,phase);
   assert.ok(f.slot.querySelector("[data-portfolio-more]"));assert.equal(f.requests.length,1);assert.equal(f.details.length,["initial-inline","inline"].includes(phase)?0:1);
   f.click("[data-portfolio-more]");assert.deepEqual(f.requests[1].cursor,page("house",a,30,true).nextCursor);f.mount.dispose();
  }
 }
});

test("R3 pending same-post photo change reuses request and validates latest photo only",async()=>{
 for(const [initial,latest] of [[5,2],[1,3]]){
  const f=await mounted({tab:"grid",query:"?post="+post+"&photo="+initial});await resolvePage(f);
  f.navigate("?post="+post+"&photo="+latest);assert.equal(f.details.length,1);assert.equal(f.details[0].signal.aborted,false);
  f.details[0].resolve(page("house",a,90,false,3));await tick();
  const dialog=f.slot.querySelector('[data-portfolio-viewer="'+post+'"]');assert.equal(dialog.open,true);assert.equal(dialog.querySelectorAll("[data-portfolio-slide]")[latest-1].hidden,false);
  assert.equal(f.win.location.search,"?post="+post+"&photo="+latest);assert.deepEqual(f.history,[]);assert.equal(f.requests.length,1);f.mount.dispose();
 }
});

test("R3 actual Gallery next/prev notify native and direct-link close removes off-page dialog without reread",async()=>{
 const f=await mounted(linked());await resolvePage(f);f.details[0].resolve(page("house",a,90,false,3));await tick();
 const viewer=()=>f.slot.querySelector('[data-portfolio-viewer="'+post+'"]');
 emit(viewer().querySelector("[data-portfolio-next]"),"click",{},true);await tick();
 assert.equal(viewer().querySelectorAll("[data-portfolio-slide]")[2].hidden,false);assert.equal(f.win.location.search,"?post="+post+"&photo=3");
 emit(viewer().querySelector("[data-portfolio-prev]"),"click",{},true);await tick();
 assert.equal(viewer().querySelectorAll("[data-portfolio-slide]")[1].hidden,false);assert.equal(f.win.location.search,"?post="+post+"&photo=2");
 emit(viewer().querySelector("[data-portfolio-close]"),"click",{},true);await tick();
 assert.equal(viewer(),null);assert.equal(f.win.location.search,"");assert.equal(f.details.length,1);assert.equal(f.requests.length,1);assert.deepEqual(f.history,["replace","replace","replace"]);assert.equal(f.slot.querySelectorAll("[data-portfolio-open]").length,2);f.mount.dispose();
});

test("R3 valid initial URL survives page and detail retry until media bounds are known",async()=>{
 const f=await mounted(linked()),initial=f.win.location.href;
 f.requests[0].reject({kind:"transient"});await tick();assert.equal(f.win.location.href,initial);
 f.click("[data-portfolio-retry]");await resolvePage(f);assert.equal(f.win.location.href,initial);
 f.details[0].reject({kind:"transient"});await tick();assert.equal(f.win.location.href,initial);
 f.click("[data-portfolio-detail-retry]");f.details[1].resolve(page("house",a,90,false,2));await tick();
 assert.equal(f.slot.querySelector('[data-portfolio-viewer="'+post+'"]').open,true);assert.equal(f.win.location.href,initial);assert.deepEqual(f.history,[]);f.mount.dispose();
});

test("R3 invalid arrival removes only post/photo and leaves unrelated URL state",async()=>{
 const f=await mounted({tab:"grid",query:"?post="+post+"&photo=5"});await resolvePage(f);
 // Simulate unrelated owner history state changing while the detail is pending.
 f.win.history.replaceState(null,"","?keep=1&post="+post+"&photo=5#anchor");
 f.details[0].resolve(page("house",a,90,false,1));await tick();
 assert.equal(f.win.location.pathname,"/piner/house/grid");assert.equal(f.win.location.search,"?keep=1");assert.equal(f.win.location.hash,"#anchor");
 assert.equal(f.slot.querySelectorAll("[data-portfolio-open]").length,2);assert.ok(f.slot.querySelector("[data-portfolio-more]"));assert.deepEqual(f.history,["replace","replace"]);f.mount.dispose();
});

test("R3 MyTime malformed/throwing authority fails closed before same-target paths",async()=>{
 for(const provider of [()=>null,()=>[null],()=>{throw Error("authority");}]){
  for(const photo of [1,2]){
   let valid=true;const frames=[];
   const life=createPortfolioReadLifecycle({space:"mytime",authorizedStudents:()=>valid?[]:provider(),read:async()=>page("mytime",null,30,false,2),render:m=>frames.push(m)});
   await life.select(null);await life.setTarget({postId:id(30),photo:1});valid=false;
   await life.setTarget({postId:id(30),photo});assert.equal(frames.at(-1).state,"denied");assert.deepEqual(frames.at(-1).posts,[]);life.dispose();
  }
 }
});

test("R2 terminal empty after hide/removal retains accepted ordered posts and finishes pagination",async()=>{
 const frames=[],requests=[];const life=createPortfolioReadLifecycle({space:"house",authorizedStudents:()=>[a],render:m=>frames.push(m),read:s=>new Promise(resolve=>requests.push({s,resolve}))});
 const p=life.select(a);requests[0].resolve(page("house",a,30,true));await p;
 const more=life.loadMore();requests[1].resolve(statePage("house",a,"empty"));await more;
 assert.equal(frames.at(-1).state,"ready");assert.equal(frames.at(-1).pagination,"ready");assert.deepEqual(frames.at(-1).posts.map(p=>p.key),[id(30)]);
 await life.loadMore();assert.equal(requests.length,2);
});

test("R2 equal timestamp postId boundary rejects equality/regression even on terminal page",async()=>{
 for(const n of [30,40,20]){
  const f=await mounted();await resolvePage(f);f.click("[data-portfolio-more]");await resolvePage(f,n,false);
  assert.equal(f.slot.querySelectorAll(".portfolio-post").length,n===20?2:0);f.mount.dispose();
 }
});

test("R2 real Feed binder preserves photo2 and focused arrow through loading/success/transient error",async()=>{
 const f=await mounted();await resolvePage(f);f.click('[data-feed-step="1"]');
 f.slot.querySelector('[data-feed-step="-1"]').focus();
 const check=()=>{const card=f.slot.querySelector('[data-feed-post="'+id(30)+'"]');assert.equal(card.querySelectorAll("[data-feed-slide]")[1].hidden,false);assert.equal(f.doc.activeElement,card.querySelector('[data-feed-step="-1"]'));};
 f.click("[data-portfolio-more]");await tick();check();
 f.requests[1].reject({kind:"transient"});await tick();check();
 f.click("[data-portfolio-more]");await resolvePage(f,20,false);check();assert.deepEqual(f.history,[]);f.mount.dispose();
});

test("R2 real Gallery binder preserves photo/focus/URL with zero pagination history mutations",async()=>{
 const f=await mounted({tab:"grid"});await resolvePage(f,30,true,3);
 f.click('[data-portfolio-index="1"]');f.slot.querySelector("[data-portfolio-next]").focus();
 const before=[...f.history],url=f.win.location.href;
 const check=()=>{const dialog=f.slot.querySelector('[data-portfolio-viewer="'+id(30)+'"]');assert.equal(dialog.open,true);assert.equal(dialog.querySelectorAll("[data-portfolio-slide]")[1].hidden,false);assert.equal(f.doc.activeElement,dialog.querySelector("[data-portfolio-next]"));assert.equal(f.win.location.href,url);assert.deepEqual(f.history,before);};
 f.click("[data-portfolio-more]");await tick();check();f.requests[1].reject({kind:"transient"});await tick();check();
 f.click("[data-portfolio-more]");await resolvePage(f,20,false);check();f.mount.dispose();
});

test("R2 Feed deep link does not reset an accepted slide on pagination; query changes still choose their photo",async()=>{
 const f=await mounted({query:"?post="+id(30)+"&photo=1"});await resolvePage(f);f.click('[data-feed-step="1"]');
 f.click("[data-portfolio-more]");await tick();assert.equal(f.slot.querySelectorAll("[data-feed-slide]")[1].hidden,false);
 await resolvePage(f,20,false);assert.equal(f.slot.querySelectorAll("[data-feed-slide]")[1].hidden,false);
 f.navigate("?post="+id(30)+"&photo=2");await tick();f.navigate("?post="+id(30)+"&photo=1");await tick();assert.equal(f.slot.querySelectorAll("[data-feed-slide]")[0].hidden,false);assert.deepEqual(f.history,[]);f.mount.dispose();
});

test("R2 normal Feed per-post interaction survives off-page mode; selection clears it",async()=>{
 const f=await mounted();await resolvePage(f);f.click('[data-feed-step="1"]');
 f.navigate("?post="+post+"&photo=1");await tick();f.details[0].resolve(page("house",a,90));await tick();
 f.navigate("/piner/house");await tick();assert.equal(f.slot.querySelectorAll("[data-feed-slide]")[1].hidden,false);
 f.select(b);await tick();f.requests.at(-1).resolve(page("house",b,30,false,2));await tick();assert.equal(f.slot.querySelectorAll("[data-feed-slide]")[0].hidden,false);f.mount.dispose();
});

test("R2 binder snapshot is plain data; invalid saved slide clamps to new media count",async()=>{
 const f=dom({studentId:a,otherId:b});f.slot.innerHTML=renderPortfolio("house","home",page("house",a,30,false,3).model);
 let dispose=bindPortfolioInteractions({root:f.slot.querySelector(".portfolio"),chrome:f.chrome,window:f.win});await tick();f.click('[data-feed-step="1"]');f.click('[data-feed-step="1"]');
 const snapshot=dispose.snapshot();assert.deepEqual(JSON.parse(JSON.stringify(snapshot)),snapshot);assert.deepEqual(snapshot.feeds,[{postId:id(30),slide:2}]);dispose();assert.equal(dispose.snapshot(),null);
 f.slot.innerHTML=renderPortfolio("house","home",page("house",a,30,false,2).model);
 dispose=bindPortfolioInteractions({root:f.slot.querySelector(".portfolio"),chrome:f.chrome,window:f.win,snapshot});await tick();assert.equal(f.slot.querySelectorAll("[data-feed-slide]")[1].hidden,false);dispose();
});

test("R2 static plus native repeated mount: one actual retry/more click means one request",async()=>{
 const f=dom({studentId:a,otherId:b});f.slot.innerHTML='<section class="portfolio" data-portfolio-state="error"><button data-portfolio-retry>retry</button></section>';
 const legacy=bindPortfolioInteractions({root:f.slot.querySelector(".portfolio"),chrome:f.chrome,window:f.win,legacy:true});
 const old=bindNativePortfolioLifecycle(f.args);await tick();old.dispose();legacy();
 f.mount=bindNativePortfolioLifecycle(f.args);await tick();assert.equal(f.requests.length,2);
 f.requests[1].reject(Error("unavailable"));await tick();f.click("[data-portfolio-retry]");assert.equal(f.requests.length,3);
 await resolvePage(f);f.click("[data-portfolio-more]");assert.equal(f.requests.length,4);f.mount.dispose();
});

test("R2 authority disappears on rejected page2; malformed/throwing providers fail closed",async()=>{
 for(const provider of [()=>null,()=>({}),()=>[a,null],()=>{throw Error("authority");}]){
  for(const space of ["house","mytime"]){const frames=[];let valid=true,reject;const life=createPortfolioReadLifecycle({space,authorizedStudents:()=>valid?[a]:provider(),read:()=>new Promise((_,r)=>{reject=r;}),render:m=>frames.push(m)});
   const promise=life.select(space==="house"?a:null);valid=false;reject({kind:"transient"});await promise;assert.equal(frames.at(-1).state,"denied");assert.equal(frames.at(-1).posts.length,0);}
 }
 const f=await mounted();await resolvePage(f);f.click("[data-portfolio-more]");f.chrome.children=f.chrome.children.filter(c=>c!==f.students[0]);f.requests[1].reject({kind:"transient"});await tick();assert.equal(f.slot.querySelectorAll(".portfolio-post").length,0);assert.match(f.slot.innerHTML,/data-portfolio-state="denied"/);
});

test("R2 already-resolved A reply cannot beat synchronous selection B fence or retain A URL",async()=>{
 const f=await mounted(linked());f.requests[0].resolve(page("house",a));f.select(b);
 assert.equal(f.win.location.search,"");assert.equal(f.slot.querySelectorAll(".portfolio-post").length,0);
 await tick();assert.equal(f.requests[1].studentId,b);assert.equal(f.details.length,0);assert.equal(f.requests[0].signal.aborted,true);f.mount.dispose();
});

test("R2 initial off-page Gallery detail opens only its dialog/photo, without an extra tile/history",async()=>{
 const f=await mounted(linked());const initial=f.win.location.href;await resolvePage(f);
 assert.equal(f.details.length,1);assert.equal(f.details[0].postId,post);assert.equal(f.details[0].cache,"no-store");
 assert.equal(f.win.location.href,initial);assert.deepEqual(f.history,[]);
 f.details[0].resolve(page("house",a,90,false,3));await tick();
 assert.equal(f.slot.querySelectorAll("[data-portfolio-open]").length,2);
 const dialog=f.slot.querySelector('[data-portfolio-viewer="'+post+'"]');assert.equal(dialog.open,true);assert.equal(dialog.querySelectorAll("[data-portfolio-slide]")[1].hidden,false);
 assert.deepEqual(f.history,[]);f.mount.dispose();
});

test("R2 off-page Feed uses existing one-card presentation; clearing query restores ordered retained pages/cursor",async()=>{
 const f=await mounted(linked("home"));await resolvePage(f);f.details[0].resolve(page("house",a,90,false,3));await tick();
 assert.equal(f.slot.querySelectorAll(".portfolio-post").length,1);assert.equal(f.slot.querySelectorAll("dialog").length,0);
 assert.equal(f.slot.querySelector("[data-feed-post]").dataset.feedPost,post);assert.equal(f.slot.querySelectorAll("[data-feed-slide]")[1].hidden,false);
 assert.equal(f.slot.querySelector("[data-portfolio-more]"),null);
 f.navigate("/piner/house");await tick();assert.equal(f.slot.querySelector("[data-feed-post]").dataset.feedPost,id(30));assert.ok(f.slot.querySelector("[data-portfolio-more]"));assert.deepEqual(f.history,[]);
 f.click("[data-portfolio-more]");assert.deepEqual(f.requests[1].cursor,page("house",a,30,true).nextCursor);f.mount.dispose();
});

test("R2 initial loaded target needs no detail; later pagination target creates no duplicate Gallery dialog",async()=>{
 const f=await mounted({tab:"grid",query:"?post="+id(30)+"&photo=2"});await resolvePage(f,30,true,2);assert.equal(f.details.length,0);assert.equal(f.slot.querySelector("dialog").open,true);f.mount.dispose();
 const g=await mounted({tab:"grid",query:"?post="+id(20)+"&photo=2"});await resolvePage(g);g.details[0].resolve(page("house",a,20,false,2));await tick();
 g.click("[data-portfolio-more]");await resolvePage(g,20,false,2);assert.equal(g.slot.querySelectorAll('[data-portfolio-viewer="'+id(20)+'"]').length,1);assert.equal(g.slot.querySelectorAll("[data-portfolio-open]").length,4);g.mount.dispose();
});

test("R2 detail late replies never survive query change/clear, selection, logout or pagehide",async()=>{
 for(const action of ["query","clear","selection","logout","pagehide"]){
  const f=await mounted(linked());await resolvePage(f);const pending=f.details[0];
  if(action==="query")f.navigate("?post="+id(80)+"&photo=1");
  if(action==="clear")f.navigate("/piner/house/grid");
  if(action==="selection")f.select(b);
  if(action==="logout")emit(f.chrome,"piner:sign-out");
  if(action==="pagehide")emit(f.win,"pagehide");
  assert.equal(pending.signal.aborted,true);pending.resolve(page("house",a,90,false,2));await tick();
  assert.equal(f.slot.querySelector('[data-portfolio-viewer="'+post+'"]'),null);
  if(["selection","logout","pagehide"].includes(action))assert.equal(f.win.location.search,"");
  f.mount.dispose();
 }
});

test("R2 back/forward target changes resolve only current post/photo; query clearing retains unrelated URL state",async()=>{
 const f=await mounted(linked());await resolvePage(f);f.navigate("?post="+id(80)+"&photo=1");await tick();assert.equal(f.details.length,2);
 f.details[0].resolve(page("house",a,90,false,2));f.details[1].resolve(page("house",a,80,false,3));await tick();
 assert.equal(f.slot.querySelector('[data-portfolio-viewer="'+post+'"]'),null);assert.equal(f.slot.querySelector('[data-portfolio-viewer="'+id(80)+'"]').open,true);
 f.navigate("?post="+id(80)+"&photo=3");await tick();assert.equal(f.details.length,2);assert.equal(f.slot.querySelector('[data-portfolio-viewer="'+id(80)+'"]').querySelectorAll("[data-portfolio-slide]")[2].hidden,false);
 f.navigate("?keep=1&post="+post+"&photo=2#anchor");f.select(b);assert.equal(f.win.location.search,"?keep=1");assert.equal(f.win.location.hash,"#anchor");f.mount.dispose();
});

test("R2 Gallery tile selection aborts pending off-page target; its late reply never renders",async()=>{
 const f=await mounted(linked());await resolvePage(f);f.click('[data-portfolio-index="1"]');await tick();
 assert.equal(f.details[0].signal.aborted,true);assert.equal(f.win.location.search,"?post="+id(30)+"&photo=2");
 f.details[0].resolve(page("house",a,90,false,3));await tick();assert.equal(f.slot.querySelector('[data-portfolio-viewer="'+post+'"]'),null);assert.equal(f.slot.querySelector("dialog").open,true);
 assert.deepEqual(f.history,["push"]);f.mount.dispose();
});

test("R2 malformed/wrong-scope detail response fails closed, not inserted into collection",async()=>{
 const invalid=[()=>page("house",b,90),()=>page("mytime",null,90),()=>page("house",a,80),()=>page("house",a,90,true),()=>statePage("house",a,"empty"),()=>{const p=page("house",a,90);p.model.posts.push(page("house",a,80).model.posts[0]);return p;},()=>{const p=page("house",a,90);p.model.posts[0].editorialVersion=3;return p;}];
 for(const response of invalid){const f=await mounted(linked());await resolvePage(f);f.details[0].resolve(response());await tick();assert.match(f.slot.innerHTML,/data-portfolio-state="error"/);assert.equal(f.slot.querySelectorAll("dialog").length,0);f.mount.dispose();}
});

test("R2 transient detail retry is single-flight; denied/expired/lost authority rejection removes pages",async()=>{
 const f=await mounted(linked());await resolvePage(f);f.details[0].reject({kind:"transient"});await tick();assert.equal(f.slot.querySelectorAll("[data-portfolio-open]").length,2);
 f.click("[data-portfolio-detail-retry]");assert.equal(f.details.length,2);f.details[1].resolve(page("house",a,90,false,2));await tick();assert.equal(f.slot.querySelectorAll("dialog").length,2);f.mount.dispose();
 for(const kind of ["denied","expired","lost"]){const g=await mounted(linked());await resolvePage(g);if(kind==="lost")g.chrome.children=g.chrome.children.filter(c=>c!==g.students[0]);g.details[0].reject({kind:kind==="lost"?"transient":kind});await tick();assert.match(g.slot.innerHTML,/data-portfolio-state="denied"/);assert.equal(g.win.location.search,"");g.mount.dispose();}
});

test("R2 optional detail omitted has honest unavailable state and no paging/public fallback",async()=>{
 const f=dom({studentId:a,otherId:b,...linked("home")});delete f.args.readDetail;f.mount=bindNativePortfolioLifecycle(f.args);await tick();await resolvePage(f);assert.equal(f.requests.length,1);assert.equal(f.details.length,0);assert.match(f.slot.innerHTML,/data-portfolio-state="error"/);assert.equal(f.slot.querySelector("[data-portfolio-detail-retry]"),null);f.navigate("/piner/house");await tick();assert.equal(f.slot.querySelectorAll(".portfolio-post").length,1);f.mount.dispose();
});

test("R2 exact private media path grammar correlates program/student/post/version/attachment",()=>{
 for(const space of ["house","mytime"]){const studentId=space==="house"?a:null;
  const item={postId:id(30),occurredAt:"2026-11-26T12:00:00.000Z",editorialVersion:2,caption:"caption",media:[{attachmentId:id(130),position:1}]};
  const scope={space,studentId,memberChrome:{runtime:true,selectedId:studentId,students:[{id:a}]}};
  const good=mediaLink({space,studentId,postId:item.postId,editorialVersion:2,attachmentId:id(130)});
  const bad=[good+"?x=1",good+"#x",good+"/extra",good.replace("/2/","/02/"),good.replace("/2/","/3/"),good.replace(item.postId,id(31)),good.replace(id(130),id(131)),good.replace("AFTERSCHOOL","afterschool").replace("MYTIME","mytime"),good.replace("/media/","/media/%41"),"/relative/image",good.replace("/"+a+"/","/"+b+"/")];
  for(const src of bad.filter(x=>x!==good))assert.equal(projectPortfolioPage(space,{items:[item],nextCursor:null},()=>src,scope).model.state,"error",src);
  const p=page(space,studentId,30);assert.equal(validatePortfolioReadPage(p,space,studentId),true);
  for(const src of bad.filter(x=>x!==good&&x!==good.replace(id(130),id(131)))){const altered=structuredClone(p);altered.model.posts[0].media[0].src=src;assert.equal(validatePortfolioReadPage(altered,space,studentId),false,src);}
 }
});
