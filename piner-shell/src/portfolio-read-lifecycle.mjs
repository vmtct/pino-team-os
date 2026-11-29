import {validatePortfolioReadPage} from "./portfolio-read-model.mjs";

// Injection only: both ports reauthorize every request, with cache:'no-store'.
// read({space,studentId,cursor,signal,cache}) -> {model,nextCursor}
// readDetail?({space,studentId,postId,signal,cache}) -> ready one-post/null-cursor page.
// Only rejection {kind:'transient'} retains normal pages for retry.
// {kind:'denied'|'expired'} clears all private content; other/invalid failures
// clear as error. Raw diagnostics are never rendered.
// onInvalidTarget?() clears only navigation query state, synchronously, without
// calling setTarget. The lifecycle discards detail and renders retained pages.
const canonical=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
export function createPortfolioReadLifecycle({space,authorizedStudents,read,readDetail,render,onInvalidTarget}){
 if(!["house","mytime"].includes(space)||typeof authorizedStudents!=="function"||typeof read!=="function"||typeof render!=="function"||readDetail!==undefined&&typeof readDetail!=="function"||onInvalidTarget!==undefined&&typeof onInvalidTarget!=="function")throw new TypeError("Invalid portfolio lifecycle");
 let generation=0,active=null,selection=null,closed=false,model=null,cursor=null,pagination="ready";
 let target=null,detail=null,detailActive=null,detailGeneration=0;
 const cursors=new Set();
 function allowed(id){
  try{const ids=authorizedStudents();return Array.isArray(ids)&&ids.every(canonical)&&(space==="mytime"?id===null:canonical(id)&&ids.includes(id));}catch{return false;}
 }
 function cancelDetail(){detailGeneration++;detailActive?.abort();detailActive=null;detail=null;}
 function cancel(){generation++;active?.abort();active=null;cancelDetail();}
 function forget(){model=null;cursor=null;cursors.clear();pagination="ready";}
 const metadata=()=>target?{detail:{postId:target.postId,photo:target.photo,state:detail?.state??"loading",post:detail?.post?structuredClone(detail.post):null,retryable:detail?.retryable===true}}:{};
 const show=(state,profileKey=null)=>render({space,state,profileKey,posts:[]});
 function display(){if(model)render({...structuredClone(model),pagination,...metadata()});}
 function clear(state,id=null){forget();cancelDetail();target=null;show(state,id);}
 function deny(){cancel();selection=null;clear("denied");}
 function loadedTarget(){return model?.posts.find(p=>p.key===target?.postId);}
 function validTarget(post){
  if(!target||!post||target.photo<=post.media.length)return true;
  cancelDetail();target=null;onInvalidTarget?.();return false;
 }
 async function requestDetail(){
  if(closed||!selection||!target||!model||active||detailActive)return;
  const current=selection,wanted=target;
  if(!allowed(current.id)){deny();return;}
  if(loadedTarget()){if(validTarget(loadedTarget())){cancelDetail();detail={state:"inline"};}display();return;}
  if(typeof readDetail!=="function"){detail={state:"error",retryable:false};display();return;}
  const ticket=detailGeneration,scopeTicket=generation,controller=new AbortController();detailActive=controller;
  detail={state:"loading"};display();
  const fresh=()=>!closed&&ticket===detailGeneration&&scopeTicket===generation&&selection===current&&target===wanted&&!controller.signal.aborted;
  try{
   const result=await readDetail({space,studentId:current.id,postId:wanted.postId,signal:controller.signal,cache:"no-store"});
   if(!fresh())return;
   if(!allowed(current.id)){deny();return;}
   if(!validatePortfolioReadPage(result,space,current.id)||result.model.state!=="ready"||result.model.posts.length!==1||result.model.posts[0].key!==wanted.postId||result.nextCursor!==null)throw new TypeError("Invalid portfolio detail");
   if(validTarget(result.model.posts[0]))detail={state:"ready",post:structuredClone(result.model.posts[0])};display();
  }catch(error){
   if(!fresh())return;
   if(!allowed(current.id)||["denied","expired"].includes(error?.kind)){deny();return;}
   if(error?.kind==="transient"){detail={state:"error",retryable:true};display();}
   else clear("error",current.id);
  }finally{if(detailActive===controller)detailActive=null;}
 }
 async function request(more){
  const current=selection;if(closed||!current||active||more&&(!model||!cursor))return;
  if(!allowed(current.id)){deny();return;}
  const ticket=generation,controller=new AbortController(),sent=more?cursor:null;active=controller;
  if(more){pagination="loadingMore";display();}else show("loading",current.id);
  const fresh=()=>!closed&&ticket===generation&&selection===current&&!controller.signal.aborted;
  try{
   const result=await read({space,studentId:current.id,cursor:sent===null?null:Object.freeze({...sent}),signal:controller.signal,cache:"no-store"});
   if(!fresh())return;
   if(!allowed(current.id)){deny();return;}
   if(!validatePortfolioReadPage(result,space,current.id,more?model.posts.at(-1):null))throw new TypeError("Invalid portfolio page");
   const page=result.model,next=result.nextCursor;
   if(["denied","expired","no-profile"].includes(page.state)){deny();return;}
   if(page.state==="error")throw new TypeError("Reader unavailable");
   if(more&&!["ready","empty"].includes(page.state))throw new TypeError("Invalid continuation");
   if(more){
    const keys=new Set(model.posts.map(p=>p.key)),paths=new Set(model.posts.flatMap(p=>p.media.map(m=>m.src)));
    if(page.posts.some(p=>keys.has(p.key)||p.media.some(m=>paths.has(m.src))))throw new TypeError("Duplicate page");
   }
   if(next&&cursors.has(JSON.stringify(next)))throw new TypeError("Repeated cursor");
   const accepted=structuredClone(page);
   model=more?{...model,posts:[...model.posts,...accepted.posts]}:accepted;
   cursor=next===null?null:Object.freeze({...next});
   if(cursor)cursors.add(JSON.stringify(cursor));
   pagination=cursor?"hasMore":"ready";
   if(loadedTarget()&&validTarget(loadedTarget())){cancelDetail();detail={state:"inline"};}
   display();
  }catch(error){
   if(!fresh())return;
   if(!allowed(current.id)||["denied","expired"].includes(error?.kind)){deny();return;}
   if(more&&error?.kind==="transient"){pagination="continuationError";display();}
   else clear("error",current.id);
  }finally{
   if(active===controller){active=null;if(target&&!detail)void requestDetail();}
  }
 }
 function select(id){
  if(closed)return;
  cancel();selection=null;forget();target=null;
  if(!allowed(id)){show(space==="house"&&id===null?"no-profile":"denied");return;}
  selection={id};return request(false);
 }
 function setTarget(value){
  if(closed)return;
  if(selection&&!allowed(selection.id)){deny();return;}
  if(value!==null&&(!value||!canonical(value.postId)||!Number.isInteger(value.photo)||value.photo<1||value.photo>5))value=null;
  if(target?.postId===value?.postId&&target?.photo===value?.photo)return;
  if(target&&value&&target.postId===value.postId){target.photo=value.photo;validTarget(loadedTarget()??detail?.post);display();return;}
  cancelDetail();target=value?{postId:value.postId,photo:value.photo}:null;
  validTarget(loadedTarget());
  display();if(target)return requestDetail();
 }
 function retry(){if(!closed&&selection)return select(selection.id);}
 function retryDetail(){if(!closed&&target&&detail?.retryable){cancelDetail();return requestDetail();}}
 function loadMore(){return request(true);}
 function suspend(){if(closed)return;cancel();selection=null;clear("loading");}
 function checkAuthority(){if(selection&&!allowed(selection.id))deny();}
 function invalidate(){if(closed)return;closed=true;cancel();selection=null;clear("denied");}
 return Object.freeze({select,retry,loadMore,setTarget,retryDetail,suspend,checkAuthority,invalidate,dispose:invalidate});
}
