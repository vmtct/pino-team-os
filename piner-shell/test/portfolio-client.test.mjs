import test from "node:test";
import assert from "node:assert/strict";
import vm from "node:vm";
import {bindPortfolioInteractions,PORTFOLIO_CLIENT} from "../src/portfolio-client.mjs";
import {CLIENT} from "../src/client.mjs";

// Small pure DOM stand-in: exercise the actual served binder without a browser.
class Node extends EventTarget{
 constructor(){super();this.dataset={};this.many=new Map();this.one=new Map();this.listeners=new Set();this.removed=[];this.hidden=false;}
 addEventListener(type,fn){this.listeners.add(fn);super.addEventListener(type,fn);}
 removeEventListener(type,fn){this.listeners.delete(fn);this.removed.push(fn);super.removeEventListener(type,fn);}
 querySelectorAll(s){return this.many.get(s)||[];}
 querySelector(s){return this.one.get(s)||null;}
 focus(){this.doc.activeElement=this;this.focuses=(this.focuses||0)+1;}
 closest(){return null;}
 replaceChildren(){this.replaced=true;}
 setAttribute(){}
}
const emit=(node,type,props={})=>{const e=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(props))Object.defineProperty(e,k,{value:v});node.dispatchEvent(e);return e;};
function harness(){
 const root=new Node(),chrome=new Node(),win=new Node(),dialog=new Node(),card=new Node(),track=new Node();
 const doc={activeElement:null,createElement:()=>new Node()};
 const close=new Node(),prev=new Node(),next=new Node(),counter=new Node(),opener=new Node(),feedCounter=new Node();
 for(const button of [close,prev,next,opener])button.doc=doc;
 opener.dataset.portfolioOpen="post";dialog.dataset.portfolioViewer="post";card.dataset.feedPost="feed";
 const slides=[new Node(),new Node()],frames=[new Node(),new Node()];
 root.many.set("[data-feed-post]",[card]);root.many.set("[data-portfolio-viewer]",[dialog]);root.many.set("[data-portfolio-open]",[opener]);root.many.set("dialog",[dialog]);
 card.many.set("[data-feed-slide]",frames);card.one.set("[data-feed-counter]",feedCounter);
 dialog.many.set("[data-portfolio-slide]",slides);
 for(const [sel,node] of [["[data-portfolio-close]",close],["[data-portfolio-prev]",prev],["[data-portfolio-next]",next],["[data-portfolio-counter]",counter],[".portfolio-slides",track]])dialog.one.set(sel,node);
 dialog.showModal=()=>{dialog.open=true;};dialog.close=()=>{dialog.open=false;emit(dialog,"close");};
 let url=new URL("https://test.invalid/piner/house/grid");const historyCalls=[];
 win.document=doc;
 win.history={state:null,pushState(state,unused,to){this.state=state;url=new URL(to,url);historyCalls.push("push");},replaceState(state,unused,to){this.state=state;url=new URL(to,url);historyCalls.push("replace");},back(){historyCalls.push("back");}};
 const location={};for(const field of ["href","pathname","search","hash"])Object.defineProperty(location,field,{get:()=>url[field]});
 // Browser Location is a stable object whose properties change with history.
 Object.defineProperty(win,"location",{get:()=>location,configurable:true});
 const args={root,chrome,window:win};
 return {args,root,chrome,win,doc,dialog,card,track,slides,frames,close,prev,next,opener,counter,feedCounter,historyCalls,url:to=>{url=new URL(to,url);},nodes:[root,chrome,win,dialog,card,track]};
}
const target=(selector,node)=>({closest:s=>s===selector?node:null});

test("PAP-2432 served and reusable scripts parse with one interaction implementation",()=>{
 assert.doesNotThrow(()=>new vm.Script(PORTFOLIO_CLIENT));
 assert.doesNotThrow(()=>new vm.Script(CLIENT));
 assert.ok(PORTFOLIO_CLIENT.includes(bindPortfolioInteractions.toString()));
});

test("PAP-2432 Feed inline arrows, keyboard, touch and history remain disposable",async()=>{
 const f=harness(),dispose=bindPortfolioInteractions(f.args);await Promise.resolve();
 const arrow={dataset:{feedStep:"1"}};
 emit(f.card,"click",{target:target("[data-feed-step]",arrow)});assert.equal(f.frames[0].hidden,true);
 emit(f.card,"keydown",{key:"ArrowLeft"});assert.equal(f.frames[0].hidden,false);
 emit(f.card,"pointerdown",{pointerType:"touch",clientX:100,clientY:0,target:{closest:()=>null}});
 emit(f.card,"pointerup",{clientX:0,clientY:1});assert.equal(f.frames[1].hidden,false);
 f.url("?post=feed&photo=1");emit(f.win,"popstate");assert.equal(f.frames[0].hidden,false);
 dispose();f.url("?post=feed&photo=2");emit(f.win,"popstate");assert.equal(f.frames[0].hidden,false);
 assert.ok(f.nodes.every(n=>n.listeners.size===0));
});

test("PAP-2432 Gallery deep link/back-forward, focus, keyboard and touch preserve semantics",async()=>{
 const f=harness();f.url("?post=post&photo=2");
 const dispose=bindPortfolioInteractions(f.args);await Promise.resolve();
 assert.equal(f.dialog.open,true);assert.equal(f.slides[1].hidden,false);assert.equal(f.doc.activeElement,f.close);
 emit(f.dialog,"keydown",{key:"ArrowLeft"});assert.equal(f.prev.disabled,true);assert.equal(f.next.disabled,false);
 emit(f.track,"pointerdown",{clientX:100});emit(f.track,"pointerup",{clientX:0});assert.equal(f.next.disabled,true);
 f.url("/piner/house/grid");emit(f.win,"popstate");assert.equal(f.dialog.open,false);assert.equal(f.doc.activeElement,f.opener);
 emit(f.root,"click",{target:target("[data-portfolio-open]",f.opener)});assert.equal(f.dialog.open,true);assert.equal(f.historyCalls.at(-1),"push");
 emit(f.root,"click",{target:target("[data-portfolio-close]",f.close)});assert.equal(f.historyCalls.at(-1),"back");assert.equal(f.doc.activeElement,f.opener);
 dispose();
});

test("PAP-2432 repeated binds dispose old global listeners, close dialog without history/focus effects and fence callbacks",async()=>{
 const f=harness();f.url("?post=post&photo=1");
 const old=bindPortfolioInteractions(f.args);await Promise.resolve();assert.equal(f.dialog.open,true);
 const late=[...f.win.listeners],before=f.historyCalls.length,focuses=f.opener.focuses||0;
 const next=bindPortfolioInteractions(f.args);
 assert.equal(f.dialog.open,false);assert.equal(f.historyCalls.length,before);assert.equal(f.opener.focuses||0,focuses);
 for(const callback of late)callback(new Event("popstate"));
 old();await Promise.resolve();assert.equal(f.dialog.open,true);
 next();next();assert.equal(f.dialog.open,false);assert.ok(f.nodes.every(n=>n.listeners.size===0));
 for(const node of f.nodes)for(const callback of node.removed)callback(new Event("popstate"));
 assert.equal(f.dialog.open,false);
});

test("PAP-2432 dispose before queued deep-link callback never opens removed markup",async()=>{
 const f=harness();f.url("?post=post&photo=1");const dispose=bindPortfolioInteractions(f.args);dispose();
 await Promise.resolve();assert.notEqual(f.dialog.open,true);assert.ok(f.nodes.every(n=>n.listeners.size===0));
});

test("PAP-2432 static initialization cannot double-bind an active native mount",async()=>{
 const f=harness(),dispose=bindPortfolioInteractions(f.args);await Promise.resolve();
 f.chrome[Symbol.for("piner.portfolio.mount")]={};
 const count=f.win.listeners.size;
 const ignored=bindPortfolioInteractions({...f.args,legacy:true});
 assert.equal(f.win.listeners.size,count);ignored();assert.equal(f.win.listeners.size,count);
 dispose();assert.ok(f.nodes.every(n=>n.listeners.size===0));
});

test("PAP-2432 actual serialized legacy binder runs and sign-out prevents resurrection",async()=>{
 const f=harness();f.doc.querySelector=s=>s.includes("member-chrome")?f.chrome:f.root;
 vm.runInNewContext(PORTFOLIO_CLIENT,{document:f.doc,window:f.win,queueMicrotask,URL,Symbol});
 await Promise.resolve();f.url("?post=post&photo=1");emit(f.win,"popstate");assert.equal(f.dialog.open,true);
 emit(f.chrome,"piner:sign-out");assert.equal(f.dialog.open,false);assert.equal(f.root.hidden,true);
 emit(f.win,"popstate");assert.equal(f.dialog.open,false);assert.ok(f.nodes.every(n=>n.listeners.size===0));
});
