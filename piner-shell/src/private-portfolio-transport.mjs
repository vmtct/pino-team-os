import {validatePortfolioReadPage} from "./portfolio-read-model.mjs";
const id=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const error=kind=>Object.assign(new Error("Portfolio read failed"),{kind});
const instant=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function createPrivatePortfolioTransport(fetcher=globalThis.fetch?.bind(globalThis)){
 async function request(kind,{space,studentId,cursor=null,postId,signal,cache}){
  if(cache!=="no-store"||!["house","mytime"].includes(space)||(space==="house"?!id(studentId):studentId!==null)||typeof fetcher!=="function")throw error("error");
  const q=new URLSearchParams({program:space==="house"?"AFTERSCHOOL":"MYTIME"});
  if(space==="house")q.set("studentId",studentId);
  if(kind==="detail"){
   if(!id(postId))throw error("error");q.set("postId",postId);
  }else{
   q.set("limit","10");
   if(cursor!==null){
    if(!cursor||Object.keys(cursor).length!==3||!id(cursor.postId)||!instant(cursor.occurredAt)||!Number.isSafeInteger(cursor.editorialVersion)||cursor.editorialVersion<2)throw error("error");
    q.set("cursorPostId",cursor.postId);q.set("cursorOccurredAt",cursor.occurredAt);q.set("cursorEditorialVersion",String(cursor.editorialVersion));
   }
  }
  let response;
  try{response=await fetcher("/api/piner/portfolio/"+kind+"?"+q,{method:"GET",credentials:"same-origin",cache:"no-store",redirect:"error",signal,headers:{accept:"application/json"}});}
  catch(e){if(e?.name==="AbortError"||signal?.aborted)throw e;throw error(e instanceof TypeError?"transient":"error");}
  // A hidden/revoked/missing target is definitive: native must fence retained pages.
  if(response.status!==200)throw error(response.status===401?"expired":[403,404,409].includes(response.status)?"denied":[429,502,503,504].includes(response.status)?"transient":"error");
  let page;
  try{
   if(response.redirected||!/^application\/json(?:;\s*charset=utf-8)?$/i.test(response.headers.get("content-type")??""))throw error("error");
   page=await response.json();
  }catch(e){if(e?.name==="AbortError"||signal?.aborted)throw e;throw error("error");}
  const previous=cursor===null?null:{key:cursor.postId,occurredAt:cursor.occurredAt};
  if(!validatePortfolioReadPage(page,space,studentId,previous)||!["ready","empty"].includes(page.model.state)||kind==="detail"&&(page.model.state!=="ready"||page.model.posts.length!==1||page.model.posts[0].key!==postId||page.nextCursor!==null))throw error("error");
  return page;
 }
 return Object.freeze({read:options=>request("list",options),readDetail:options=>request("detail",options)});
}
export const {read,readDetail}=createPrivatePortfolioTransport();
