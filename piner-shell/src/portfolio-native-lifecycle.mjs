// Injection only: owner supplies a portfolio-only slot and authorized read ports.
// This mount disposes legacy binding before rendering. Do not initialize legacy
// after mounting. Owner dispatches piner:authority-changed and disposes on route/
// program changes. No fetch implementation, route, or runtime admission here.
import {createPortfolioReadLifecycle} from "./portfolio-read-lifecycle.mjs";
import {renderPortfolio} from "./portfolio-view.mjs";
import {bindPortfolioInteractions,disposePortfolioInteractions} from "./portfolio-client.mjs";
const mountKey=Symbol.for("piner.portfolio.mount");
export function bindNativePortfolioLifecycle({chrome,slot,window:win,space,tab,read,readDetail,bindInteractions}){
 if(chrome?.dataset?.memberSession!=="true"||!slot||!win||!["house","mytime"].includes(space)||!["home","grid"].includes(tab)||typeof read!=="function")return null;
 const member=chrome.querySelector(".member");
 if(member?.dataset?.pinerSpace!==space||member?.dataset?.unifiedTab!==tab)return null;
 chrome[mountKey]?.dispose();
 disposePortfolioInteractions(chrome);
 let bind=bindInteractions??((slot,context)=>bindPortfolioInteractions({...context,root:slot.querySelector(".portfolio")}));
 const options=()=>Array.from(chrome.querySelectorAll("[data-student-id]"));
 const selected=()=>space==="house"?options().find(x=>x.getAttribute("aria-selected")==="true")?.dataset.studentId??null:null;
 let disposeInteractions=null,closed=false,scheduled=false,current=null,initializing=true,lastReady=false,lastProfile=null;
 let interactions={feeds:[],focus:null},lastTarget=null,binderQueryChange=false;
 function url(){if(!win?.location)return null;return new URL(win.location.href??(win.location.pathname+(win.location.search??"")+(win.location.hash??"")),"https://portfolio.invalid");}
 const mountedPath=url()?.pathname;
 function cleanLink(){
  const u=url();if(!u||u.pathname!==mountedPath||!win.history)return;
  if(u.searchParams.has("post")||u.searchParams.has("photo")){
   u.searchParams.delete("post");u.searchParams.delete("photo");
   win.history.replaceState(null,"",u.pathname+u.search+u.hash);
  }
 }
 function queryTarget(){
  const u=url(),q=u?.searchParams;
  if(!q||q.size!==2||q.getAll("post").length!==1||q.getAll("photo").length!==1||!/^\d$/.test(q.get("photo")))return null;
  const postId=q.get("post"),photo=Number(q.get("photo"));
  return /^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(postId)&&photo>=1&&photo<=5?{postId,photo}:null;
 }
 const sameScope=()=>{
  const m=chrome?.querySelector(".member");
  return chrome?.dataset?.memberSession==="true"&&m?.dataset?.pinerSpace===space&&m?.dataset?.unifiedTab===tab;
 };
 const lifecycle=createPortfolioReadLifecycle({space,authorizedStudents:()=>{
  if(!sameScope())throw new Error("Scope changed");
  return options().map(x=>x.dataset.studentId);
 },read,readDetail,onInvalidTarget:cleanLink,render(model){
  const ready=model.state==="ready"||model.state==="empty"&&!!model.detail;
  const retained=ready&&lastReady&&model.profileKey===lastProfile;
  const captured=retained?disposeInteractions?.snapshot?.():null;
  if(!retained)interactions={feeds:[],focus:null};
  if(captured){
   const feeds=new Map(interactions.feeds.map(f=>[f.postId,f]));
   for(const f of captured.feeds??[])feeds.set(f.postId,f);
   interactions={feeds:[...feeds.values()],focus:captured.focus};
  }
  const target=model.detail?model.detail.postId+":"+model.detail.photo:null;
  const snapshot=retained?{feeds:interactions.feeds.filter(f=>target===lastTarget||f.postId!==model.detail?.postId),focus:target===lastTarget||binderQueryChange?interactions.focus:null}:null;
  disposeInteractions?.();disposeInteractions=null;
  if(["denied","no-profile"].includes(model.state))cleanLink();
  lastReady=ready;lastProfile=model.profileKey;lastTarget=target;
  slot.innerHTML=renderPortfolio(space,tab,model)??"";
  if(ready)disposeInteractions=bind(slot,{chrome,window:win,legacy:false,snapshot,onQueryChange:interactionQueryChanged})??null;
 }});
 function refresh(){
  if(closed)return;
  current=selected();const pending=lifecycle.select(current);
  void lifecycle.setTarget(queryTarget());return pending;
 }
 function selectionChanged(){
  if(space!=="house"||closed)return;
  if(!sameScope()){invalidate();return;}
  if(!initializing)cleanLink();
  // Fence synchronously before chrome's selection-restoration microtask.
  lastReady=false;lifecycle.suspend();
  if(scheduled)return;scheduled=true;
  queueMicrotask(()=>{scheduled=false;if(!closed)void refresh();});
 }
 function retry(){if(!closed){const pending=lifecycle.retry();void lifecycle.setTarget(queryTarget());return pending;}}
 function click(e){
  if(closed)return;
  if(e.target?.closest?.("[data-portfolio-detail-retry]"))void lifecycle.retryDetail();
  else if(e.target?.closest?.("[data-portfolio-retry]"))void retry();
  else if(e.target?.closest?.("[data-portfolio-more]"))void lifecycle.loadMore();
 }
 function authorityChanged(){
  if(closed)return;
  if(!sameScope()){invalidate();return;}
  lifecycle.checkAuthority();
  if(space==="house"&&current!==null&&!options().some(x=>x.dataset.studentId===current))return;
  if(selected()!==current)selectionChanged();
 }
 function syncTarget(){if(closed)return;authorityChanged();if(!closed)void lifecycle.setTarget(queryTarget());}
 // Only the binder's synchronous history update carries its current focus.
 // Scope/authority transitions still clear snapshots through retained above.
 function interactionQueryChanged(){binderQueryChange=true;try{syncTarget();}finally{binderQueryChange=false;}}
 function popstate(){if(url()?.pathname===mountedPath)syncTarget();}
 function pageshow(e){if(e.persisted)invalidate();}
 function invalidate(){
  if(closed)return;closed=true;cleanLink();lastReady=false;lifecycle.invalidate();
  chrome.removeEventListener("piner:select-student",selectionChanged);
  chrome.removeEventListener("piner:portfolio-retry",retry);
  chrome.removeEventListener("piner:authority-changed",authorityChanged);
  chrome.removeEventListener("piner:sign-out",invalidate);
  slot.removeEventListener("click",click);
  win.removeEventListener("pagehide",invalidate);
  win.removeEventListener("pageshow",pageshow);
  win.removeEventListener("popstate",popstate);
  if(chrome[mountKey]===mount)delete chrome[mountKey];
  chrome=null;slot=null;win=null;bindInteractions=null;bind=null;read=null;readDetail=null;
 }
 const mount=Object.freeze({invalidate,dispose:invalidate,refresh,checkAuthority:authorityChanged,syncTarget});
 chrome[mountKey]=mount;
 chrome.addEventListener("piner:select-student",selectionChanged);
 chrome.addEventListener("piner:portfolio-retry",retry);
 chrome.addEventListener("piner:authority-changed",authorityChanged);
 chrome.addEventListener("piner:sign-out",invalidate);
 slot.addEventListener("click",click);
 win.addEventListener("pagehide",invalidate);
 win.addEventListener("pageshow",pageshow);
 win.addEventListener("popstate",popstate);
 selectionChanged();if(space==="mytime")void refresh();
 initializing=false;
 return mount;
}
