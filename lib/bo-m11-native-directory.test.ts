import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {handleMyTimeWorkshop,type WorkshopEnv} from "./mytime-workshop-handler";
import {handleBoOperationalReadRequest} from "./bo-read-handler";
import {boProductionWorkshopNavigation,browserTddNavigation} from "./workspace-adapters/navigation";
import {workshopBinding} from "../app/components/mytime-workshop/schema";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),other=id(2),parent=id(3),event=id(4),actor=id(5),staff=id(6);
const cfg={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const origin="https://bo.pinohouse.art",accounts="/api/bo/identity/afterschool-users",workshop="/api/bo/learning/mytime-workshops",q="?centerId="+center;
function req(p:string,method="GET",extra:Record<string,string>={}){return new Request(origin+p,{method,headers:{host:"bo.pinohouse.art",cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...extra}});}
test("PAP-2706 exact native Afterschool and Workshop pages, history and scoped reads only, disabled by default",()=>{
 for(const page of ["/bo/afterschool-accounts"+q,"/bo/mytime-workshops"+q+"&record="+event])assert.equal(decideM11ShellRequest(req(page),cfg).kind,"bo-native",page);
 for(const p of [accounts+q+"&limit=50&afterParentId="+parent,accounts+"/"+parent+"/history"+q+"&cursor=opaque_1&limit=25",workshop+q+"&limit=100&beforeId="+event,workshop+"/"+event+q,workshop+"/"+event+"/history"+q+"&limit=50"])assert.equal(decideM11ShellRequest(req(p),cfg).kind,"bo-native-api",p);
 for(const p of [accounts,accounts+q+"&centerId="+center,accounts+q+"&limit=51",accounts+"/person-options"+q,accounts+"/"+parent+"/pin/reset"+q,accounts+"/"+parent+"/history"+q+"&cursor=bad%2Fcursor",workshop+"/lookup/staff"+q,workshop+"/"+event+"/cancel"+q,workshop+"/"+event+q+"&limit=1",workshop+q+"&beforeId=bad",workshop+q+"&limit=101",workshop+"/"+event+"/history/extra"+q,"/bo/afterschool-accounts"+q+"&record="+parent,"/bo/mytime-workshops"+q+"&record=invalid","/bo/mytime-workshops"+q+"&fixture=1"])assert.equal(decideM11ShellRequest(req(p),cfg).kind,"deny",p);
 for(const p of [accounts+q,workshop+q,workshop+"/"+event+q,accounts+"/"+parent+"/history"+q]){
  for(const method of ["POST","PATCH","DELETE","HEAD"])assert.equal(decideM11ShellRequest(req(p,method),cfg).kind,"deny",p+method);
  assert.equal(decideM11ShellRequest(req(p,"GET",{"sec-fetch-site":"cross-site"}),cfg).kind,"deny");
  assert.equal(decideM11ShellRequest(req(p),{...cfg,BO_PRODUCTION_NATIVE_BE:"disabled"}).kind,"legacy");
 }
});
test("PAP-2706 BFFs independently prove real staff, permission and selected Center; existing redacted history",async()=>{
 const calls:{path:string;resource?:unknown;method:string}[]=[];
 let principal={surface:"BO",entitled:true,userId:actor,email:"synthetic@example.invalid",staffMemberId:staff,displayName:"Synthetic",permissionKeys:["team.bo.access","identity.parent_directory.view","learning.mytime_workshop.bo_view"]};
 const env:WorkshopEnv={...cfg,PINO_BO_CORE:{async executeWithStaffPassword(r,t){assert.equal(t,"synthetic");calls.push(r);
  if(r.path==="context")return {status:200,requestId:"context",body:{data:principal}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Synthetic Center"}]}};
  assert.equal(r.method,"GET");assert.deepEqual(r.resource,{centerId:center});
  const data=r.path.startsWith("identity/")?r.path.includes("/history")?{events:[],nextCursor:null}:{scopeCenterId:center,items:[],nextParentId:null}:{scopeCenterId:center,events:[],nextBeforeId:null};
  return {status:200,requestId:"read",body:{data}};
 }}};
 const ar=accounts+q+"&limit=50",hr=accounts+"/"+parent+"/history"+q+"&limit=25",wr=workshop+q+"&limit=100";
 const account=(p:string,e=env)=>handleBoOperationalReadRequest(req(p),e,p.split("?")[0].slice("/api/bo/".length));
 assert.equal((await account(ar)).status,200);assert.equal(calls.at(-1)?.path,"identity/afterschool-users?limit=50");
 calls.length=0;assert.equal((await account(hr)).status,200);assert.equal(calls.at(-1)?.path,"identity/afterschool-users/"+parent+"/history?limit=25");
 calls.length=0;assert.equal((await handleMyTimeWorkshop(req(wr),env,"BO")).status,200);assert.equal(calls.at(-1)?.path,"learning/mytime-workshops"+q+"&limit=100");
 calls.length=0;assert.equal((await account(ar.replace(center,other))).status,403);assert.deepEqual(calls.map(r=>r.path),["context","context","centers"]);
 calls.length=0;assert.equal((await handleMyTimeWorkshop(req(wr.replace(center,other)),env,"BO")).status,403);assert.deepEqual(calls.map(r=>r.path),["context","context","centers"]);
 calls.length=0;principal={...principal,permissionKeys:["team.bo.access"]};
 assert.equal((await account(ar)).status,403);assert.deepEqual(calls.map(r=>r.path),["context"]);
 calls.length=0;assert.equal((await handleMyTimeWorkshop(req(wr),env,"BO")).status,403);assert.deepEqual(calls.map(r=>r.path),["context"]);
 calls.length=0;assert.equal((await account(ar,{...env,BO_PRODUCTION_NATIVE_BE:"disabled"})).status,404);
 assert.equal((await handleMyTimeWorkshop(req(wr),{...env,BO_PRODUCTION_NATIVE_BE:"disabled"},"BO")).status,404);
 assert.equal((await handleMyTimeWorkshop(req(wr,"GET",{cookie:"pino_staff_password_session=synthetic; pino_support_session=synthetic"}),env,"BO")).status,403);
 assert.equal(calls.length,0);
});
test("PAP-2706 native Workshop navigation is feature-specific and retains Center across drawer/detail/history",()=>{
 let url=new URL(origin+"/bo/mytime-workshops"+q),state:unknown=null;
 const descriptors=new Map<string,PropertyDescriptor|undefined>(),win=new EventTarget();
 const globals={location:{get href(){return url.href},get hostname(){return url.hostname},get host(){return url.host},get origin(){return url.origin},get pathname(){return url.pathname},get search(){return url.search}},window:win,history:{get state(){return state},pushState(s:unknown,_t:string,p:string){state=s;url=new URL(p,url)},replaceState(s:unknown,_t:string,p:string){state=s;url=new URL(p,url)}}};
 try{
  for(const [k,v] of Object.entries(globals)){descriptors.set(k,Object.getOwnPropertyDescriptor(globalThis,k));Object.defineProperty(globalThis,k,{configurable:true,value:v});}
  const {query}=workshopBinding("BO",{centers:[],missions:[],specialties:[],staff:[]},{read:"view",create:"create",edit:"edit",history:"view"});
  assert.throws(()=>browserTddNavigation("BO","mytime-workshops",query));
  const n=boProductionWorkshopNavigation(query);
  n.change({kind:"drawer",recordId:event,tab:"overview",query});
  n.change({kind:"detail",recordId:event,tab:"history",query},true);
  assert.equal(n.read().kind,"detail");assert.equal(n.read().tab,"history");assert.equal(url.searchParams.get("centerId"),center);
  n.change({kind:"table",tab:"overview",query});assert.equal(url.searchParams.get("record"),null);
  url=new URL(origin+"/bo/parents"+q);assert.throws(()=>boProductionWorkshopNavigation(query));
 }finally{for(const [k,v] of descriptors)if(v)Object.defineProperty(globalThis,k,v);else Reflect.deleteProperty(globalThis,k);}
});
test("PAP-2706 retain actual account and Workshop renderer; no mock nor PIN writer for admitted production mode",()=>{
 const read=(f:string)=>readFileSync(f,"utf8");
 const account=read("app/bo/afterschool-accounts/page.tsx"),directory=read("app/bo/afterschool-accounts/AfterschoolAccounts.tsx"),page=read("app/bo/mytime-workshops/page.tsx"),runtime=read("app/components/mytime-workshop/WorkshopRuntime.tsx"),workspace=read("app/components/mytime-workshop/WorkshopWorkspace.tsx");
 assert.match(account,/await authorizeM11BoOperations/);assert.match(account,/<AfterschoolAccounts readOnly\/>/);
 assert.match(directory,/const actionsEnabled = !readOnly && !preview/);assert.match(directory,/const pinActionDrawer = !readOnly && !preview/);assert.match(directory,/const pickerEnabled=!readOnly&&/);
 assert.match(directory,/<AfterschoolHistory parentId=\{detail.id\}/);
 assert.match(page,/<BoWorkshopTdd productionRead\/>/);assert.match(runtime,/m11DirectoryReadApi\(url,method,centerId\)/);
 assert.match(runtime,/active\.principal\?\.userId!==actor/);assert.match(workspace,/productionRead\?boProductionWorkshopNavigation/);
 assert.match(workspace,/const writable=allowed&&context.surface==="HO"/);assert.match(workspace,/const creatable=allowed&&context.surface==="HO"/);
});
