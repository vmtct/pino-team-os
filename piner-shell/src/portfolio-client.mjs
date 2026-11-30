// One interaction implementation for static scripts and injected native mounts.
// Native mounts MUST dispose the chrome's static binder before replacing markup.
const disposalKey=Symbol.for("piner.portfolio.dispose");
export function disposePortfolioInteractions(chrome){chrome?.[disposalKey]?.();}
export function bindPortfolioInteractions({root,chrome,window:win=globalThis.window,legacy=false,snapshot=null,onQueryChange}={}){
 const key=Symbol.for("piner.portfolio.dispose");
 if(legacy&&chrome?.[Symbol.for("piner.portfolio.mount")])return ()=>{};
 chrome?.[key]?.();
 let window=win,document=win?.document,location=win?.location,history=win?.history,disposed=false;
 const removers=[],feeds=[],controls=[];
 const remember=(node,descriptor)=>{if(node)controls.push({node,descriptor});};
 const capture=()=>({feeds:feeds.map(f=>({postId:f.postId,slide:f.slide()})),focus:controls.find(c=>c.node===document?.activeElement)?.descriptor??null});
 function on(target,type,callback){
  if(!target)return;
  const guarded=e=>{if(!disposed)callback(e);};
  target.addEventListener(type,guarded);
  removers.push(()=>{target.removeEventListener(type,guarded);target=null;callback=null;});
 }
 function dispose(){
  if(disposed)return;disposed=true;
  for(const remove of removers.splice(0))remove();
  feeds.length=0;controls.length=0;
  if(active?.open)active.close();
  active=null;opener=null;startX=null;
  if(chrome?.[key]===dispose)delete chrome[key];
  root=null;chrome=null;document=null;window=null;location=null;history=null;win=null;
  onQueryChange=null;snapshot=null;
 }
 if(!root||!chrome||!win)return ()=>{};
 chrome[key]=dispose;
 dispose.snapshot=()=>disposed?null:capture();
 if(legacy)on(root,"click",e=>{if(e.target?.closest?.("[data-portfolio-retry]"))chrome.dispatchEvent(new window.CustomEvent("piner:portfolio-retry",{bubbles:true}));});
 // PAP-2377 Feed carousel only; Gallery viewer and profile/provider lifecycle remain separate.
 for(const card of root.querySelectorAll("[data-feed-post]")){
  const frames=Array.from(card.querySelectorAll("[data-feed-slide]")),counter=card.querySelector("[data-feed-counter]");
  let slide=0,touch=null;
  feeds.push({postId:card.dataset.feedPost,slide:()=>slide});
  for(const arrow of card.querySelectorAll("[data-feed-step]"))remember(arrow,{kind:"feed",postId:card.dataset.feedPost,step:arrow.dataset.feedStep});
  function showFeed(n){slide=(n+frames.length)%frames.length;frames.forEach((el,i)=>{el.hidden=i!==slide;});if(counter)counter.textContent=(slide+1)+" / "+frames.length;}
  function syncFeed(){const q=new URL(location.href).searchParams,n=Number(q.get("photo"));if(q.size===2&&q.getAll("post").length===1&&q.getAll("photo").length===1&&q.get("post")===card.dataset.feedPost&&/^[1-5]$/.test(q.get("photo"))&&n<=frames.length)showFeed(n-1);}
  on(card,"click",e=>{const arrow=e.target.closest("[data-feed-step]");if(arrow)showFeed(slide+Number(arrow.dataset.feedStep));});
  on(card,"keydown",e=>{if(frames.length>1&&(e.key==="ArrowLeft"||e.key==="ArrowRight")){e.preventDefault();showFeed(slide+(e.key==="ArrowLeft"?-1:1));}});
  on(card,"pointerdown",e=>{if(e.pointerType==="touch"&&!e.target.closest("button"))touch={x:e.clientX,y:e.clientY};});
  on(card,"pointercancel",()=>{touch=null;});
  on(card,"pointerup",e=>{if(touch&&frames.length>1){const dx=e.clientX-touch.x,dy=e.clientY-touch.y;if(Math.abs(dx)>45&&Math.abs(dx)>Math.abs(dy))showFeed(slide+(dx<0?1:-1));}touch=null;});
  const saved=Array.isArray(snapshot?.feeds)?snapshot.feeds.find(f=>f.postId===card.dataset.feedPost):null;
  on(window,"popstate",syncFeed);syncFeed();
  if(Number.isInteger(saved?.slide)&&saved.slide>=0)showFeed(Math.min(saved.slide,frames.length-1));
 }
 const selected=()=>chrome.querySelector("[data-student-id][aria-selected=true]")?.dataset.studentId??null;
 const initial=selected();
 let active=null,index=0,opener=null,startX=null;
 const basePath=location.pathname;
 function projectedLink(){const u=new URL(location.href),q=u.searchParams;if(u.pathname!==basePath||q.size!==2||q.getAll("post").length!==1||q.getAll("photo").length!==1)return null;const key=q.get("post"),photo=q.get("photo");if(!/^[A-Za-z0-9_-]{1,80}$/.test(key)||!/^[1-5]$/.test(photo))return null;const dialog=Array.from(root.querySelectorAll("[data-portfolio-viewer]")).find(x=>x.dataset.portfolioViewer===key);const n=Number(photo)-1;return dialog&&n<dialog.querySelectorAll("[data-portfolio-slide]").length?{dialog,n}:null;}
 function urlFor(dialog,n){const u=new URL(location.href);u.search="";u.hash="";u.searchParams.set("post",dialog.dataset.portfolioViewer);u.searchParams.set("photo",String(n+1));return u.pathname+u.search;}
 function cleanURL(){const u=new URL(location.href);if(u.searchParams.has("post")||u.searchParams.has("photo")){u.searchParams.delete("post");u.searchParams.delete("photo");history.replaceState(null,"",u.pathname+u.search+u.hash);onQueryChange?.();}}
 function openViewer(dialog,n,button,push){if(active?.open&&active!==dialog){const old=active;active=null;old.close();}const already=active===dialog&&dialog.open;active=dialog;opener=button||Array.from(root.querySelectorAll("[data-portfolio-open]")).find(x=>x.dataset.portfolioOpen===dialog.dataset.portfolioViewer);show(n,false);if(!active.open)active.showModal();if(!already)active.querySelector("[data-portfolio-close]").focus();if(push){history.pushState({pinerPortfolio:true},"",urlFor(active,index));onQueryChange?.();}}
 function syncURL(){const link=projectedLink();if(link){openViewer(link.dialog,link.n,null,false);}else if(active?.open){active.close();}}
 function slides(){return Array.from(active?.querySelectorAll("[data-portfolio-slide]")??[]);}
 function show(n,write=true){const all=slides();if(!all.length)return;index=Math.max(0,Math.min(all.length-1,n));all.forEach((el,i)=>{el.hidden=i!==index;});active.querySelector("[data-portfolio-counter]").textContent=(index+1)+" / "+all.length;const prev=active.querySelector("[data-portfolio-prev]"),next=active.querySelector("[data-portfolio-next]"),focus=document.activeElement;if(active.open&&((focus===prev&&index===0)||(focus===next&&index===all.length-1)))active.querySelector("[data-portfolio-close]").focus();prev.disabled=index===0;next.disabled=index===all.length-1;if(write&&active.open&&projectedLink()){history.replaceState(history.state,"",urlFor(active,index));onQueryChange?.();}}
 function dismiss(){if(active?.open)active.close();}
 function clear(){cleanURL();dismiss();active=null;opener=null;const state=document.createElement("div");state.className="empty-state portfolio-state";state.dataset.portfolioState="loading";state.setAttribute("role","status");state.textContent="Đang tải nội dung cho hồ sơ đã chọn…";root.replaceChildren(state);root.dataset.portfolioState="loading";}
 on(root,"click",e=>{const open=e.target.closest("[data-portfolio-open]");if(open){const next=Array.from(root.querySelectorAll("[data-portfolio-viewer]")).find(x=>x.dataset.portfolioViewer===open.dataset.portfolioOpen);if(!next)return;openViewer(next,Number(open.dataset.portfolioIndex)||0,open,true);return;}if(!active)return;if(e.target.closest("[data-portfolio-close]"))dismiss();else if(e.target.closest("[data-portfolio-prev]"))show(index-1);else if(e.target.closest("[data-portfolio-next]"))show(index+1);});
 for(const dialog of root.querySelectorAll("dialog")){on(dialog,"close",()=>{if(active===dialog){active=null;opener?.focus();opener=null;if(projectedLink()){if(history.state?.pinerPortfolio)history.back();else cleanURL();}}});on(dialog,"keydown",e=>{if(e.key==="ArrowLeft"||e.key==="ArrowRight"){e.preventDefault();show(index+(e.key==="ArrowLeft"?-1:1));}});const track=dialog.querySelector(".portfolio-slides");on(track,"pointerdown",e=>{startX=e.clientX;});on(track,"pointercancel",()=>{startX=null;});on(track,"pointerup",e=>{if(startX!==null&&Math.abs(e.clientX-startX)>45)show(index+(e.clientX<startX?1:-1));startX=null;});}
 if(legacy)on(chrome,"piner:select-student",e=>{if(e.detail?.id!==initial)clear();});
 if(legacy)on(chrome,"piner:sign-out",()=>{clear();root.hidden=true;dispose();});
 on(window,"popstate",syncURL);
 for(const dialog of root.querySelectorAll("[data-portfolio-viewer]"))for(const kind of ["close","prev","next"])remember(dialog.querySelector("[data-portfolio-"+kind+"]"),{kind,postId:dialog.dataset.portfolioViewer});
 for(const button of root.querySelectorAll("[data-portfolio-open]"))remember(button,{kind:"open",postId:button.dataset.portfolioOpen,index:button.dataset.portfolioIndex??"0"});
 queueMicrotask(()=>{if(disposed)return;if(legacy&&selected()!==initial)clear();else{syncURL();const focus=snapshot?.focus;const match=controls.find(c=>JSON.stringify(c.descriptor)===JSON.stringify(focus));if(match&&!match.node.disabled&&(["feed","open"].includes(focus.kind)?!active?.open:active?.open&&active.dataset.portfolioViewer===focus.postId))match.node.focus({preventScroll:true});}snapshot=null;});
 on(window,"pagehide",()=>{dismiss();root.hidden=true;});
 on(window,"pageshow",e=>{if(e.persisted)location.reload();});
 return dispose;
}
// Wrangler may add its name helper inside the serialized binder.
export const PORTFOLIO_CLIENT="(()=>{const __name=fn=>fn;("+bindPortfolioInteractions.toString()+")({root:document.querySelector('.portfolio')||document.querySelector('[data-portfolio-state]'),chrome:document.querySelector('[data-member-chrome]'),window,legacy:true});})();";
