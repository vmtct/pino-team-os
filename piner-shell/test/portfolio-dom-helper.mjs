// Minimal deterministic DOM for composing the real renderer, binder and mount.
// No browser, transport or application behavior is supplied by this helper.
export class Element extends EventTarget{
 constructor(tag="div",attrs={},doc=null){super();this.tagName=tag;this.attrs=attrs;this.dataset={};this.children=[];this.parentElement=null;this.doc=doc;this.listeners=new Map();for(const [k,v] of Object.entries(attrs))if(k.startsWith("data-"))this.dataset[k.slice(5).replace(/-([a-z])/g,(_,x)=>x.toUpperCase())]=v;this.hidden="hidden" in attrs;this.disabled="disabled" in attrs;}
 addEventListener(type,fn){if(!this.listeners.has(type))this.listeners.set(type,new Set());this.listeners.get(type).add(fn);super.addEventListener(type,fn);}
 removeEventListener(type,fn){this.listeners.get(type)?.delete(fn);super.removeEventListener(type,fn);}
 getAttribute(name){return this.attrs[name]??null;}
 setAttribute(name,v){this.attrs[name]=v;}
 matches(selector){
  if(selector.startsWith("."))return (this.attrs.class??"").split(" ").includes(selector.slice(1));
  if(selector.startsWith("["))return [...selector.matchAll(/\[([^=\]]+)(?:=["']?([^\]"']+)["']?)?\]/g)].every(([,k,v])=>k in this.attrs&&(v===undefined||this.attrs[k]===v));
  return this.tagName===selector;
 }
 querySelectorAll(selector){return this.children.flatMap(c=>[...(c.matches(selector)?[c]:[]),...c.querySelectorAll(selector)]);}
 querySelector(selector){return this.querySelectorAll(selector)[0]??null;}
 closest(selector){return this.matches(selector)?this:this.parentElement?.closest(selector)??null;}
 append(child){child.parentElement=this;this.children.push(child);}
 set innerHTML(html){
  this.html=html;this.children=[];const stack=[this];
  for(const [,closing,tag,raw] of html.matchAll(/<(\/)?([a-z][a-z0-9-]*)([^>]*)>/gi)){
   if(closing){if(stack.length>1)stack.pop();continue;}
   const attrs={};for(const [,k,dq,sq,bare] of raw.matchAll(/([^\s=\/]+)(?:=(?:"([^"]*)"|'([^']*)'|([^\s>]+)))?/g))attrs[k]=dq??sq??bare??"";
   const node=new Element(tag,attrs,this.doc);stack.at(-1).append(node);
   if(!raw.endsWith("/")&&!["img","input","br","hr","meta","link"].includes(tag))stack.push(node);
  }
 }
 get innerHTML(){return this.html??"";}
 replaceChildren(...children){this.children=[];for(const c of children)this.append(c);}
 focus(){this.doc.activeElement=this;}
 showModal(){this.open=true;}
 close(){this.open=false;emit(this,"close");}
}
export function emit(node,type,props={},bubble=false){
 const event=new Event(type,{cancelable:true});for(const [k,v] of Object.entries(props))Object.defineProperty(event,k,{value:v});
 if(!Object.hasOwn(props,"target"))Object.defineProperty(event,"target",{value:node});
 for(let current=node;current;current=bubble?current.parentElement:null)current.dispatchEvent(event);
 return event;
}
export const tick=()=>new Promise(resolve=>setImmediate(resolve));
export function dom({space="house",tab="home",studentId,otherId,query=""}={}){
 const doc={activeElement:null,createElement:tag=>new Element(tag,{},doc)};
 const chrome=new Element("div",{"data-member-chrome":"","data-member-session":"true"},doc),slot=new Element("div",{},doc),win=new Element("window");
 const member=new Element("main",{"class":"member","data-piner-space":space,"data-unified-tab":tab},doc);chrome.append(member);member.append(slot);
 const students=[studentId,otherId].filter(Boolean).map(id=>new Element("button",{"data-student-id":id,"aria-selected":String(id===studentId)},doc));for(const s of students)chrome.append(s);
 let currentURL=new URL("https://test.invalid/piner/"+space+(tab==="grid"?"/grid":"")+query);const history=[];
 win.document=doc;win.CustomEvent=class extends Event{constructor(type,opts){super(type,opts);this.detail=opts?.detail;}};
 win.location={};for(const k of ["href","pathname","search","hash"])Object.defineProperty(win.location,k,{get:()=>currentURL[k]});
 win.history={state:null,pushState(state,unused,to){this.state=state;currentURL=new URL(to,currentURL);history.push("push");},replaceState(state,unused,to){this.state=state;currentURL=new URL(to,currentURL);history.push("replace");},back(){history.push("back");}};
 const requests=[],details=[];
 const args={chrome,slot,window:win,space,tab,read:scope=>new Promise((resolve,reject)=>requests.push({...scope,resolve,reject})),readDetail:scope=>new Promise((resolve,reject)=>details.push({...scope,resolve,reject}))};
 return {args,chrome,slot,win,doc,history,requests,details,students,
  navigate(to){currentURL=new URL(to,currentURL);emit(win,"popstate");},
  select(id){for(const s of students)s.attrs["aria-selected"]=String(s.dataset.studentId===id);emit(chrome,"piner:select-student");},
  click(selector){const node=slot.querySelector(selector);if(!node)throw Error("Missing control "+selector);emit(node,"click",{},true);},
 };
}
