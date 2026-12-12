import test from "node:test";
import assert from "node:assert/strict";
import {decideM11ShellRequest} from "./team-m11-shell-admission";
import {M11_OPENING_PAGE,M11_OPENING_API,M11_OPENING_MARKER,M11_OPENING_ACTOR,M11_OPENING_VIEW,M11_OPENING_REVIEW,createM11OpeningFetcher} from "./bo-m11-opening-contract";
import {handleM11OpeningEvidence} from "./bo-m11-opening-handler";
import type {BoAccessRequest} from "./bo-core";
const id=(n:number)=>"019d2144-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),other=id(2),receipt=id(3),round=id(4),review=id(5),asset=id(6),actor=id(7),staff=id(8);
const host="bo.pinohouse.art",origin="https://"+host,q="?centerId="+center,detail=M11_OPENING_API+"/CLASS/"+receipt,photo=detail+"/photo/"+asset,write=detail+"/review";
const config={APP_ENV:"production",TEAM_M11_SHELL_ONLY:"ho-bo-tos-shell-v1",BO_PRODUCTION_NATIVE_BE:"m11-native-be-v1"};
const marker={[M11_OPENING_MARKER]:"v1",[M11_OPENING_ACTOR]:actor};
const at="2026-12-12T00:00:00.000Z";
const row={subjectType:"CLASS",openingReceiptId:receipt,centerId:center,workDate:"2026-12-12",subjectLabel:"Synthetic",openedAt:at,submittedByLegalFullName:null,status:"PENDING",latestRoundId:round,version:1,lastModifiedAt:at,lastModifiedByLegalFullName:null,canReview:true};
const submission={eventId:round,version:1,kind:"SUBMISSION",roundId:round,actorLegalFullName:null,occurredAt:at,privateAssetId:asset,privateAssetIds:[asset],verdict:null,reason:null};
const decision={eventId:review,version:2,kind:"REVIEW",roundId:round,actorLegalFullName:"Synthetic",occurredAt:at,privateAssetId:null,privateAssetIds:[],verdict:"APPROVED",reason:""};
const reviewed={row:{...row,status:"APPROVED",canReview:false,version:2,lastModifiedByLegalFullName:"Synthetic"},history:[submission,decision]};
const command={centerId:center,expectedVersion:1,roundId:round,verdict:"APPROVED",reason:"",requestKey:id(9)};
function req(p:string,method="GET",body?:unknown,extra:Record<string,string>={}){return new Request(origin+p,{method,headers:{host,cookie:"pino_staff_password_session=synthetic","sec-fetch-site":"same-origin",...marker,...(method==="POST"?{origin,"content-type":"application/json"}:{}),...extra},...(body===undefined?{}:{body:JSON.stringify(body)})});}
test("Opening Evidence: exact native list/detail, typed receipt, scoped photo/review and no fixture paths",()=>{
 for(const p of [M11_OPENING_PAGE,M11_OPENING_PAGE+q,M11_OPENING_PAGE+"/class/"+receipt+q+"&tab=history"])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native",p);
 for(const p of [M11_OPENING_API+q+"&limit=15&offset=0",detail+q,photo+q])assert.equal(decideM11ShellRequest(req(p),config).kind,"bo-native-api",p);
 assert.equal(decideM11ShellRequest(req(write,"POST",command),config).kind,"bo-native-api");
 for(const p of [M11_OPENING_API,M11_OPENING_API+q+"&centerId="+other,M11_OPENING_API+q+"&limit=51",detail+q+"&tab=evidence",photo+q+"&assetKey=any",M11_OPENING_PAGE+"/class/00000000-0000-7000-8000-000000000001"+q,M11_OPENING_PAGE+"/class/"+receipt,M11_OPENING_PAGE+"/class/"+receipt+q+"&tab=checklist",M11_OPENING_API+"/SHIFT/"+receipt+q])assert.equal(decideM11ShellRequest(req(p),config).kind,"deny",p);
 assert.equal(decideM11ShellRequest(req(write,"POST",command,{origin:"https://foreign.invalid"}),config).kind,"deny");
 assert.equal(decideM11ShellRequest(req(write+q,"POST",command),config).kind,"deny");
});
test("Opening Evidence: actual Core read/review/receipt readback and independent selected Center permission",async()=>{
 let grants=["team.bo.access",M11_OPENING_VIEW,M11_OPENING_REVIEW],written=false,late=false,foreign=false,readback=true;
 const calls:BoAccessRequest[]=[];
 const env={...config,PINO_BO_CORE:{async executeWithStaffPassword(r:BoAccessRequest,t:string){
  assert.equal(t,"synthetic");calls.push(r);
  if(r.path==="context")return {status:200,requestId:"context",body:{data:{surface:"BO",entitled:true,userId:actor,email:"synthetic@example.invalid",staffMemberId:staff,displayName:"Synthetic",permissionKeys:late&&written?grants.filter(p=>p!==M11_OPENING_REVIEW):grants}}};
  if(r.path==="centers")return {status:200,requestId:"centers",body:{data:[{id:center,displayName:"Synthetic Center"}]}};
  assert.deepEqual(r.resource,{centerId:center});
  if(r.method==="POST"){written=true;const {centerId:_,...expected}=command;assert.deepEqual(r.body,expected);return {status:200,requestId:"review",body:{data:{outcome:"CREATED",event:{version:2,round_id:round,verdict:"APPROVED"}}}};}
  if(r.path.includes("/photo/"))return {status:200,requestId:"photo",body:{data:{mimeType:"image/png",base64:"AQID"}}};
  if(r.path.startsWith("opening-evidence?")||r.path==="opening-evidence")return {status:200,requestId:"list",body:{data:{rows:[foreign?{...row,centerId:other}:row],total:1}}};
  return {status:200,requestId:"detail",body:{data:written&&readback?reviewed:{row,history:[submission]}}};
 }}};
 const run=(p:string,m="GET",body?:unknown,e=env)=>handleM11OpeningEvidence(req(p,m,body),e,p.split("?")[0]!.slice(M11_OPENING_API.length+1).split("/").filter(Boolean));
 assert.equal((await run(M11_OPENING_API+q)).status,200);
 foreign=true;assert.equal((await run(M11_OPENING_API+q)).status,502);foreign=false;
 assert.equal((await run(detail+q)).status,200);
 assert.equal((await run(photo+q)).headers.get("cache-control"),"private, no-store");
 calls.length=0;assert.equal((await run(detail+"?centerId="+other)).status,403);assert.equal(calls.some(r=>r.path.startsWith("opening-evidence")),false);
 calls.length=0;assert.equal((await run(write,"POST",command)).status,200);assert.deepEqual(calls.filter(r=>r.path.startsWith("opening-evidence")).map(r=>r.method),["POST","GET"]);
 written=false;readback=false;calls.length=0;assert.equal((await run(write,"POST",command)).status,503);assert.equal(calls.filter(r=>r.method==="POST").length,1);
 written=false;readback=true;late=true;calls.length=0;assert.equal((await run(write,"POST",command)).status,503);assert.equal(calls.filter(r=>r.method==="POST").length,1);
 late=false;grants=grants.filter(p=>p!==M11_OPENING_REVIEW);calls.length=0;assert.equal((await run(write,"POST",command)).status,403);assert.equal(calls.some(r=>r.method==="POST"),false);
 calls.length=0;assert.equal((await run(write,"POST",{...command,actorStaffId:staff})).status,400);assert.equal(calls.length,0);
 assert.equal((await run(detail+q,"GET",undefined,{...env,BO_PRODUCTION_NATIVE_BE:"disabled"})).status,404);
});
test("Opening Evidence: existing client reader uses actor-scoped transport and refuses mismatched Center",async()=>{
 let calls=0;const f=createM11OpeningFetcher(center,actor,async(input,init)=>{calls++;assert.equal(new Headers(init?.headers).get(M11_OPENING_ACTOR),actor);return Response.json({data:[]});});
 await f(detail+q);await f(write,{method:"POST",body:JSON.stringify(command)});
 await assert.rejects(f(detail+"?centerId="+other));await assert.rejects(f(write,{method:"POST",body:JSON.stringify({...command,centerId:other})}));await assert.rejects(f("https://foreign.invalid"+detail+q));assert.equal(calls,2);
});
