// PAP-2432 / PAP-1746 PNR-APP-HUB: private Identity adapter; no Core capability.
import {projectPortfolioPage,validatePortfolioReadPage} from "./portfolio-read-model.mjs";
export const PORTFOLIO_PREFIX="/api/piner/portfolio";
const ORIGIN="https://app.staging.pinohouse.art";
const headers={"Cache-Control":"no-store, no-transform",Vary:"Cookie","X-Content-Type-Options":"nosniff","X-Robots-Tag":"noindex, nofollow, noarchive"};
export const portfolioId=v=>typeof v==="string"&&/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/.test(v);
const integer=v=>typeof v==="string"&&/^[1-9][0-9]*$/.test(v)&&Number.isSafeInteger(Number(v))?Number(v):NaN;
const instant=v=>typeof v==="string"&&Number.isFinite(Date.parse(v))&&new Date(v).toISOString()===v;
export function isPortfolioPrefix(path){
 if(path.toLowerCase().startsWith(PORTFOLIO_PREFIX))return true;
 try{return decodeURIComponent(path).toLowerCase().startsWith(PORTFOLIO_PREFIX);}catch{return false;}
}
export function portfolioAdmitted(request,env){
 const u=new URL(request.url);
 return env?.APP_ENV==="staging"&&env?.PINER_PRIVATE_PORTFOLIO_ENABLED==="true"&&typeof env?.PINER_PRIVATE_PORTFOLIO_IDENTITY?.fetch==="function"&&request.url.startsWith(ORIGIN+"/")&&u.origin===ORIGIN&&!u.username&&!u.password&&!u.port&&(!request.headers.has("host")||request.headers.get("host")==="app.staging.pinohouse.art");
}
export function portfolioReaderPage(path){return /^\/piner\/(house|mytime)(?:\/grid)?$/.test(path);}
export function parsePortfolioRoute(u){
 if(!u.pathname.startsWith(PORTFOLIO_PREFIX+"/")||u.hash||u.pathname.includes("%"))return null;
 const kind=u.pathname.slice((PORTFOLIO_PREFIX+"/").length),q=u.searchParams;
 if(kind==="subjects")return !u.search&&!u.href.endsWith("?")?{kind}:null;
 if(kind.startsWith("media/")){
  if(u.search||u.href.endsWith("?"))return null;
  const p=kind.split("/"),program=p[1];
  if(!(program==="AFTERSCHOOL"&&p.length===6&&portfolioId(p[2]))&&!(program==="MYTIME"&&p.length===5))return null;
  const [postId,v,attachmentId]=p.slice(-3);
  return portfolioId(postId)&&portfolioId(attachmentId)&&integer(v)>=2?{kind:"media"}:null;
 }
 if(!["list","detail"].includes(kind))return null;
 const program=q.get("program"),space=program==="AFTERSCHOOL"?"house":program==="MYTIME"?"mytime":null;
 if(!space)return null;
 const studentId=space==="house"?q.get("studentId"):null,expected=["program",...(space==="house"?["studentId"]:[])];
 if(space==="house"&&!portfolioId(studentId))return null;
 if(kind==="detail"){expected.push("postId");if(!portfolioId(q.get("postId")))return null;}
 else {
  expected.push("limit");if(!(integer(q.get("limit"))>=1&&integer(q.get("limit"))<=10))return null;
  const cursor=["cursorPostId","cursorOccurredAt","cursorEditorialVersion"];
  if(cursor.some(k=>q.has(k))){expected.push(...cursor);if(!portfolioId(q.get(cursor[0]))||!instant(q.get(cursor[1]))||!(integer(q.get(cursor[2]))>=2))return null;}
 }
 return [...q.keys()].length===expected.length&&expected.every(k=>q.getAll(k).length===1)?{kind,space,studentId,postId:q.get("postId")}:null;
}
const failure=status=>Response.json({error:{code:status===401?"SESSION_REQUIRED":status===403||status===409?"PORTFOLIO_DENIED":status===400?"INVALID_PORTFOLIO_REQUEST":status===405?"METHOD_NOT_ALLOWED":status===404?"PORTFOLIO_NOT_FOUND":"PORTFOLIO_UNAVAILABLE"}},{status,headers});
const safeStatus=status=>[400,401,403,404,409,429].includes(status)?status:503;
const invalid=()=>Object.assign(Error("Invalid portfolio response"),{status:500});
function metadataAllowed(request,kind){
 if(request.headers.has("origin")&&request.headers.get("origin")!==ORIGIN)return false;
 return request.headers.get("sec-fetch-site")==="same-origin"||kind==="subjects"&&request.headers.get("sec-fetch-site")==="none"&&request.headers.get("sec-fetch-mode")==="navigate"&&request.headers.get("sec-fetch-dest")==="document";
}
async function identity(request,env,path){
 const h=new Headers({accept:"application/json"});
 // Only the platform's incoming CF header is trusted, never X-Forwarded-For.
 for(const k of ["cookie","sec-fetch-site","sec-fetch-mode","sec-fetch-dest","origin","cf-connecting-ip"]){const v=request.headers.get(k);if(v!==null)h.set(k,v);}
 return env.PINER_PRIVATE_PORTFOLIO_IDENTITY.fetch(new Request(new URL(path,ORIGIN),{method:"GET",headers:h,redirect:"manual"}));
}
async function data(response){
 if(response.status!==200)throw Object.assign(Error("Portfolio unavailable"),{status:safeStatus(response.status)});
 if(!/^application\/json(?:;\s*charset=utf-8)?$/i.test(response.headers.get("content-type")??""))throw invalid();
 let body;try{body=await response.json();}catch{throw invalid();}
 if(!body||Object.keys(body).length!==1||!Object.hasOwn(body,"data"))throw invalid();
 return body.data;
}
export async function readPortfolioSubjects(request,env){
 if(!portfolioAdmitted(request,env)||!metadataAllowed(request,"subjects"))throw Object.assign(Error("Portfolio unavailable"),{status:503});
 const rows=await data(await identity(request,env,PORTFOLIO_PREFIX+"/subjects"));
 const ids=new Set();
 if(!Array.isArray(rows))throw invalid();
 return rows.map(row=>{
  if(!row||Object.keys(row).length!==2||!portfolioId(row.id)||ids.has(row.id)||typeof row.displayName!=="string"||!row.displayName.trim())throw invalid();
  ids.add(row.id);return {id:row.id,displayName:row.displayName};
 });
}
export function privateMediaPath({space,studentId,postId,editorialVersion,attachmentId}){
 return PORTFOLIO_PREFIX+"/media/"+(space==="house"?"AFTERSCHOOL/"+studentId:"MYTIME")+"/"+postId+"/"+editorialVersion+"/"+attachmentId;
}
export async function handlePrivatePortfolio(request,env){
 if(!portfolioAdmitted(request,env))return failure(503);
 if(request.method!=="GET")return failure(405);
 const u=new URL(request.url),route=request.url===u.href?parsePortfolioRoute(u):null;
 if(!route)return failure(400);
 if(!metadataAllowed(request,route.kind))return failure(403);
 try{
  if(route.kind==="subjects")return Response.json({data:await readPortfolioSubjects(request,env)},{headers});
  let students=[];
  if(route.space==="house"){
   students=await readPortfolioSubjects(request,env);
   if(!students.some(s=>s.id===route.studentId))return failure(403);
  }
  const reply=await identity(request,env,u.pathname+u.search);
  if(route.kind==="media"){
   if(reply.status!==200)return failure(safeStatus(reply.status));
   const mime=reply.headers.get("content-type");
   if(!["image/png","image/jpeg","image/webp"].includes(mime))return failure(500);
   return new Response(reply.body,{headers:{...headers,"Content-Type":mime}});
  }
  const value=await data(reply),page=route.kind==="detail"?{items:[value],nextCursor:null}:value;
  if(route.kind==="detail"&&value?.postId!==route.postId)return failure(500);
  // Successful Identity read supplies verified session; house selection additionally
  // comes from fresh server-side subjects, never from caller input alone.
  const projected=projectPortfolioPage(route.space,page,privateMediaPath,{space:route.space,studentId:route.studentId,memberChrome:{runtime:true,selectedId:route.studentId,students}});
  if(!validatePortfolioReadPage(projected,route.space,route.studentId)||!["ready","empty"].includes(projected.model.state))return failure(500);
  if(route.kind==="list"&&page.items.length>Number(u.searchParams.get("limit")))return failure(500);
  return Response.json(projected,{headers});
 }catch(e){return failure(e?.status===500?500:safeStatus(e?.status));}
}
