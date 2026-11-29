import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {createPrivatePortfolioTransport} from "../src/private-portfolio-transport.mjs";
import {mountPrivatePortfolio} from "../src/private-portfolio-browser-entry.mjs";
import {projectPortfolioPage} from "../src/portfolio-read-model.mjs";
import {CLIENT} from "../src/client.mjs";
import {renderHtml} from "../src/view.mjs";
import {parseRoute,getShellAdapter} from "../src/adapter.mjs";
import {Element,dom,emit,tick} from "./portfolio-dom-helper.mjs";
const student="01900000-0000-7000-8000-000000000001",other="01900000-0000-7000-8000-000000000004",post="01900000-0000-7000-8000-000000000002",attachment="01900000-0000-7000-8000-000000000003";
function page(space="house",studentId=student){
 return projectPortfolioPage(space,{items:[{postId:post,editorialVersion:2,caption:"Actual publication",occurredAt:"2026-11-01T00:00:00.000Z",media:[{attachmentId:attachment,position:1}]}],nextCursor:null},({space,studentId,postId,editorialVersion,attachmentId})=>"/api/piner/portfolio/media/"+(space==="house"?"AFTERSCHOOL/"+studentId:"MYTIME")+"/"+postId+"/"+editorialVersion+"/"+attachmentId,{space,studentId:space==="house"?studentId:null,memberChrome:{runtime:true,selectedId:studentId,students:[{id:studentId}]}});
}
const scope={space:"house",studentId:student,cache:"no-store"};
test("transport exact list/detail paths, scope, cache, credentials and AbortSignal; no invented browser headers",async()=>{
 const calls=[];const transport=createPrivatePortfolioTransport(async(url,options)=>{calls.push({url,options});return Response.json(page());});
 const controller=new AbortController();await transport.read({...scope,signal:controller.signal});
 assert.equal(calls[0].url,"/api/piner/portfolio/list?program=AFTERSCHOOL&studentId="+student+"&limit=10");
 const o=calls[0].options;assert.equal(o.signal,controller.signal);assert.equal(o.cache,"no-store");assert.equal(o.credentials,"same-origin");assert.equal(o.redirect,"error");assert.deepEqual(o.headers,{accept:"application/json"});
 await transport.readDetail({...scope,postId:post});assert.equal(calls[1].url,"/api/piner/portfolio/detail?program=AFTERSCHOOL&studentId="+student+"&postId="+post);
 const mytime=[];await createPrivatePortfolioTransport(async(url)=>{mytime.push(url);return Response.json(page("mytime",null));}).read({space:"mytime",studentId:null,cache:"no-store"});assert.deepEqual(mytime,["/api/piner/portfolio/list?program=MYTIME&limit=10"]);
});
// DOM capabilities needed by the actual Chrome bootstrap, layered on the shared
// parser without changing its native-owner helper or replacing application code.
function assembled({path="/piner/house",admitted=true,validated=true,students=[student,other],saved=other,fetcher}={}){
 const doc=new Element("document");doc.doc=doc;doc.activeElement=null;
 const chrome={runtime:validated,students:students.map((id,i)=>({id,label:"Learner "+(i+1)})),selectedId:students[0]??null};
 doc.innerHTML=renderHtml(parseRoute(new URL(path,"https://app.staging.pinohouse.art").pathname),getShellAdapter(),{memberChrome:chrome,privatePortfolio:admitted,portfolio:{space:path.includes("mytime")?"mytime":"house",state:"loading",posts:[]}});
 function extend(node){
  const original=node.matches.bind(node);
  node.matches=selector=>{
   const compound=/^(\.[\w-]+)(\[.*)$/.exec(selector);if(compound)return original(compound[1])&&original(compound[2]);
   const nth=/^(\w+):nth-child\((\d+)\)$/.exec(selector);if(nth)return node.tagName===nth[1]&&node.parentElement.children[Number(nth[2])-1]===node;
   return original(selector);
  };
  node.querySelectorAll=selector=>{
   const parts=selector.split(" ");
   if(parts.length>1)return node.querySelectorAll(parts[0]).flatMap(n=>n.querySelectorAll(parts.slice(1).join(" ")));
   return node.children.flatMap(c=>[...(c.matches(selector)?[c]:[]),...c.querySelectorAll(selector)]);
  };
  node.removeAttribute=name=>{delete node.attrs[name];};
  node.contains=target=>target===node||node.children.some(c=>c.contains(target));
  node.scrollTop=0;
  for(const child of node.children)extend(child);
  return node;
 }
 extend(doc);doc.createElement=tag=>extend(new Element(tag,{},doc));doc.body=doc.querySelector("body");doc.activeElement=doc.body;
 const win=new Element("window"),calls=[],storage=new Map(saved?[["piner:afterschool:selected-student",saved]]:[]);
 let current=new URL(path,"https://app.staging.pinohouse.art"),reloads=0;
 win.document=doc;win.location={};for(const k of ["href","pathname","search","hash"])Object.defineProperty(win.location,k,{get:()=>current[k]});
 win.location.reload=()=>{reloads++;};win.location.replace=to=>{current=new URL(to,current);};
 win.history={state:null,replaceState(state,unused,to){this.state=state;current=new URL(to,current);},pushState(state,unused,to){this.state=state;current=new URL(to,current);},back(){}};
 win.CustomEvent=class extends Event{constructor(type,options){super(type,options);this.detail=options?.detail;}};
 win.fetch=async(url,options)=>{calls.push({url,options});return fetcher?fetcher(url,options):Response.json(page(path.includes("mytime")?"mytime":"house",new URL(url,current).searchParams.get("studentId")));};
 const context={window:win,document:doc,location:win.location,history:win.history,fetch:win.fetch,sessionStorage:{getItem:k=>storage.get(k)??null,setItem:(k,v)=>storage.set(k,v),removeItem:k=>storage.delete(k)},performance,CustomEvent:win.CustomEvent,URL,URLSearchParams,AbortController,structuredClone,queueMicrotask,setTimeout,clearTimeout,console};
 new vm.Script(CLIENT).runInNewContext(context);
 return {win,doc,calls,storage,get reloads(){return reloads;},slot:doc.querySelector("[data-private-portfolio-slot]")};
}
test("final CLIENT restores authorized B before first native read; no A content or request",async()=>{
 const f=assembled();await tick();assert.equal(f.calls.length,1);assert.match(f.calls[0].url,new RegExp("studentId="+other));assert.match(f.slot.innerHTML,/Actual publication/);
 assert.equal(f.doc.querySelector('[data-student-id][aria-selected=true]').dataset.studentId,other);
});
test("final CLIENT public, markerless and unvalidated shells never request Portfolio",async()=>{
 for(const options of [{path:"/",students:[]},{admitted:false},{validated:false}]){const f=assembled(options);await tick();assert.equal(f.calls.length,0);}
});
test("final CLIENT MyTime self mounts and renders with zero linked Students",async()=>{
 const f=assembled({path:"/piner/mytime",students:[],saved:null});await tick();assert.equal(f.calls.length,1);assert.equal(f.calls[0].url,"/api/piner/portfolio/list?program=MYTIME&limit=10");assert.match(f.slot.innerHTML,/Actual publication/);assert.match(f.slot.innerHTML,/\/media\/MYTIME\//);
});
test("final CLIENT pagehide clears URL, rendered content, cursor and pending read; persisted pageshow reloads only",async()=>{
 let pending;const f=assembled({path:"/piner/house?post="+post+"&photo=1",fetcher:async(url,options)=>{
  if(pending)return new Promise(resolve=>{pending.resolve=resolve;});
  const p=page("house",other);p.nextCursor={postId:post,occurredAt:p.model.posts[0].occurredAt,editorialVersion:2};pending={};return Response.json(p);
 }});
 await tick();assert.match(f.slot.innerHTML,/Actual publication/);emit(f.slot,"click",{target:{closest:s=>s==="[data-portfolio-more]"?{}:null}});assert.equal(f.calls.length,2);
 emit(f.win,"pagehide");assert.equal(f.calls[1].options.signal.aborted,true);assert.doesNotMatch(f.slot.innerHTML,/Actual publication|data-portfolio-more/);assert.equal(f.win.location.search,"");
 pending.resolve(Response.json(page("house",other)));await tick();assert.doesNotMatch(f.slot.innerHTML,/Actual publication/);
 emit(f.win,"pageshow",{persisted:true});assert.equal(f.reloads,1);await tick();assert.equal(f.calls.length,2);
});
test("actual bundled transport 404 detail fences retained publication and target without a retry loop",async()=>{
 const f=assembled({path:"/piner/house?post="+other+"&photo=1",fetcher:async url=>url.includes("/detail?")?new Response("hidden private diagnostics",{status:404}):Response.json(page("house",other))});
 await tick();assert.equal(f.calls.length,2);assert.doesNotMatch(f.slot.innerHTML,/Actual publication|hidden private diagnostics|data-portfolio-detail-retry/);assert.match(f.slot.innerHTML,/data-portfolio-state="denied"/);assert.equal(f.win.location.search,"");
});
test("cursor serializes canonical complete triple and validates returned ordering",async()=>{
 let url;const transport=createPrivatePortfolioTransport(async u=>{url=u;return Response.json({model:{space:"house",profileKey:student,state:"empty",posts:[]},nextCursor:null});});
 await transport.read({...scope,cursor:{postId:post,occurredAt:"2026-11-02T00:00:00.000Z",editorialVersion:2}});
 assert.match(url,/cursorPostId=.*&cursorOccurredAt=2026-11-02T00%3A00%3A00.000Z&cursorEditorialVersion=2$/);
 const repeated=createPrivatePortfolioTransport(async()=>Response.json(page()));
 await assert.rejects(repeated.read({...scope,cursor:{postId:post,occurredAt:"2026-11-01T00:00:00.000Z",editorialVersion:2}}),e=>e.kind==="error");
});
test("invalid caller scope, cursor or detail target never fetches",async()=>{
 let calls=0;const transport=createPrivatePortfolioTransport(async()=>{calls++;});
 for(const patch of [{space:"other"},{studentId:null},{cache:"default"},{cursor:{postId:post}},{cursor:{postId:post,occurredAt:"2026-11-01",editorialVersion:2}}])await assert.rejects(transport.read({...scope,...patch}),e=>e.kind==="error");
 await assert.rejects(transport.read({space:"mytime",studentId:student,cache:"no-store"}),e=>e.kind==="error");
 await assert.rejects(transport.readDetail({...scope,postId:"bad"}),e=>e.kind==="error");assert.equal(calls,0);
});
test("safe error classes and AbortError preserved without body diagnostics",async()=>{
 for(const [status,kind] of [[401,"expired"],[403,"denied"],[409,"denied"],[429,"transient"],[503,"transient"],[400,"error"],[404,"denied"],[500,"error"],[418,"error"]]){
  const t=createPrivatePortfolioTransport(async()=>new Response("secret raw diagnostics",{status}));await assert.rejects(t.read(scope),e=>e.kind===kind&&!e.message.includes("secret"));
 }
 const abort=new DOMException("Aborted","AbortError");await assert.rejects(createPrivatePortfolioTransport(async()=>{throw abort;}).read(scope),e=>e===abort);
 await assert.rejects(createPrivatePortfolioTransport(async()=>{throw new TypeError("network secret");}).read(scope),e=>e.kind==="transient"&&e.message==="Portfolio read failed");
 await assert.rejects(createPrivatePortfolioTransport(async()=>{throw new Error("unknown secret");}).read(scope),e=>e.kind==="error"&&e.message==="Portfolio read failed");
});
test("malformed JSON, wrong scope, detail target, extra fields and unsafe media never succeed or retry",async()=>{
 const wrong=page();wrong.model.posts[0].media[0].src="https://public.invalid/raw.jpg";
 for(const value of [null,{...page(),secret:"raw"},page("house",other),wrong,{model:{space:"house",profileKey:student,state:"denied",posts:[]},nextCursor:null}])await assert.rejects(createPrivatePortfolioTransport(async()=>Response.json(value)).read(scope),e=>e.kind==="error");
 await assert.rejects(createPrivatePortfolioTransport(async()=>new Response("raw",{headers:{"Content-Type":"application/json"}})).read(scope),e=>e.kind==="error");
 await assert.rejects(createPrivatePortfolioTransport(async()=>Response.json(page())).readDetail({...scope,postId:other}),e=>e.kind==="error");
});
function browser({admitted=true,memberSession=true,slotPresent=true,space="house",tab="home"}={}){
 const f=dom({space,tab,studentId:student,otherId:other});
 f.chrome.dataset.privatePortfolioAdmitted=String(admitted);f.chrome.dataset.memberSession=String(memberSession);
 f.slot.attrs["data-private-portfolio-slot"]="";
 if(!slotPresent)delete f.slot.attrs["data-private-portfolio-slot"];
 f.win.document.querySelector=selector=>selector==='[data-piner-shell]'?f.chrome:null;
 f.win.document.querySelectorAll=()=>[];
 const calls=[];f.win.fetch=async(url,options)=>{calls.push({url,options});return Response.json(page("house",new URL(url,"https://test.invalid").searchParams.get("studentId")));};
 return {...f,calls};
}
test("markerless, unvalidated, unsupported or slotless browser shell makes no read",async()=>{
 for(const options of [{admitted:false},{memberSession:false},{slotPresent:false},{tab:"reels"}]){const f=browser(options);assert.equal(mountPrivatePortfolio(f.win),null);await tick();assert.equal(f.calls.length,0);}
 assert.equal(mountPrivatePortfolio({document:{querySelector:()=>null},location:{pathname:"/"}}),null);
});
test("actual source entry mounts imported renderer/lifecycle after Chrome selection restore and disposes on logout",async()=>{
 const f=browser();const buttons=f.chrome.querySelectorAll("[data-student-id]");
 // The Chrome bootstrap restores a still-authorized selection before mount.
 for(const b of buttons)b.setAttribute("aria-selected",String(b.dataset.studentId===other));
 const mount=mountPrivatePortfolio(f.win);assert.ok(mount);await tick();assert.equal(f.calls.length,1);assert.match(f.calls[0].url,new RegExp("studentId="+other));assert.match(f.slot.innerHTML,/Actual publication/);
 emit(f.chrome,"piner:sign-out");assert.doesNotMatch(f.slot.innerHTML,/Actual publication/);emit(f.chrome,"piner:select-student");await tick();assert.equal(f.calls.length,1);
});
test("program tab navigation preserves the next path deep link while disposing the previous reader",async()=>{
 const f=browser();assert.ok(mountPrivatePortfolio(f.win));await tick();assert.equal(f.calls.length,1);
 const target="/piner/house/grid?post="+post+"&photo=1";
 f.win.history.pushState(null,"",target);emit(f.win,"popstate");await tick();
 assert.equal(f.calls.length,1);
 f.chrome.querySelector(".member").dataset.unifiedTab="grid";
 assert.ok(mountPrivatePortfolio(f.win));await tick();
 assert.equal(f.win.location.pathname+f.win.location.search,target);
 assert.equal(f.calls.length,2);
});
const generatedURL=new URL("../src/private-portfolio-browser-script.generated.mjs",import.meta.url);
test("generated IIFE executes actual imported lifecycle after Chrome bootstrap; public and markerless do not read",async()=>{
 const {PRIVATE_PORTFOLIO_BROWSER_SCRIPT}=await import(generatedURL.href);
 for(const admitted of [true,false]){
  const f=browser({admitted});
  vm.runInNewContext(PRIVATE_PORTFOLIO_BROWSER_SCRIPT,{window:f.win,URL,URLSearchParams,AbortController,structuredClone,queueMicrotask,setTimeout,clearTimeout,console});
  await tick();assert.equal(f.calls.length,admitted?1:0);if(admitted){assert.match(f.slot.innerHTML,/Actual publication/);emit(f.win,"pagehide");assert.doesNotMatch(f.slot.innerHTML,/Actual publication/);}
 }
 let reads=0;vm.runInNewContext(PRIVATE_PORTFOLIO_BROWSER_SCRIPT,{window:{document:{querySelector:()=>null},location:{pathname:"/"},fetch(){reads++;}}});assert.equal(reads,0);
});
