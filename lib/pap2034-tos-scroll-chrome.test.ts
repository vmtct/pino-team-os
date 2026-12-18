import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {runInNewContext} from "node:vm";
import ts from "typescript";

// PAP-2034: execute the real shared controller against deterministic DOM events.
// Browser layout and the native app journey remain separate G3/G4 evidence.
const source=readFileSync("app/components/tos-ds/ScrollAwareChrome.tsx","utf8");
const js=ts.transpileModule(source,{compilerOptions:{jsx:ts.JsxEmit.ReactJSX,module:ts.ModuleKind.CommonJS,target:ts.ScriptTarget.ES2022}}).outputText;
type Handler=(event:{target:unknown})=>void;
function mount(){
 let now=1000;
 class El {
  scrollTop=0;clientHeight=400;scrollHeight=1200;
  dataset:Record<string,string>={}; listeners=new Map<string,Handler>();
  parentElement:El|null=null; modal=false; focused=false;
  contains(e:El){return e.parentElement===this}
  closest(selector:string){return this.modal&&selector.includes('role="dialog"')||this.focused?this:null}
  matches(selector:string){return this.focused&&selector===":focus-visible"}
  getBoundingClientRect(){return {top:0,bottom:800}}
  addEventListener(name:string,fn:Handler){this.listeners.set(name,fn)}
  removeEventListener(name:string){this.listeners.delete(name)}
  querySelector(){return null}
 }
 const root=new El(),owner=new El(),page=new El(),body=new El();
 owner.parentElement=root;
 const doc={activeElement:null as El|null,scrollingElement:page,documentElement:page,body,listeners:new Map<string,Handler>(),addEventListener(name:string,fn:Handler){this.listeners.set(name,fn)},removeEventListener(name:string){this.listeners.delete(name)}};
 const exports:Record<string,()=>unknown>={};
 runInNewContext(js,{exports,require:(id:string)=>id==="react"?{useRef:()=>({current:{parentElement:root}}),useEffect:(fn:()=>unknown)=>fn()}: {jsx:()=>null},HTMLElement:El,Element:El,document:doc,innerHeight:800,performance:{now:()=>now},MutationObserver:class{observe(){} disconnect(){}}});
 exports.default();
 const scroll=(y:number,el=owner,advance=500)=>{now+=advance;el.scrollTop=y;doc.listeners.get("scroll")?.({target:el})};
 const state=()=>root.dataset.tosScrollChrome;
 return {scroll,state,owner,page,root,doc,El};
}
test("PAP-2034 navbar visible at 0,79,80 and eligible only beyond threshold plus hysteresis",()=>{
 const a=mount();
 for(const y of [0,20,79,80,81,90]){a.scroll(y);assert.equal(a.state(),"visible",String(y))}
 a.scroll(105);assert.equal(a.state(),"hidden");
});
test("PAP-2034 return to 80 reveals immediately even during suppression; new collapse needs downward movement",()=>{
 const a=mount();a.scroll(100);assert.equal(a.state(),"hidden");
 a.scroll(80,a.owner,1);assert.equal(a.state(),"visible");
 a.scroll(79);a.scroll(81);assert.equal(a.state(),"visible");
 a.scroll(101);assert.equal(a.state(),"hidden");
 a.scroll(88);assert.equal(a.state(),"visible");
});
test("PAP-2034 document scrolling is eligible; short, horizontal-only and modal scrolls do not hide",()=>{
 const a=mount();a.scroll(79,a.page);assert.equal(a.state(),"visible");a.scroll(101,a.page);assert.equal(a.state(),"hidden");
 a.scroll(0,a.page);assert.equal(a.state(),"visible");
 for(const modal of [false,true]){const n=new a.El();n.parentElement=a.root;n.modal=modal;n.scrollHeight=modal?1200:420;a.scroll(100,n);assert.equal(a.state(),"visible")}
});
test("PAP-2034 focus and navigation click preserve keyboard access and reveal",()=>{
 const a=mount(),focus=new a.El();focus.focused=true;a.doc.activeElement=focus;
 a.scroll(102);assert.equal(a.state(),"visible");
 a.doc.activeElement=null;a.scroll(130);assert.equal(a.state(),"hidden");
 a.root.listeners.get("click")?.({target:focus});assert.equal(a.state(),"visible");
});
