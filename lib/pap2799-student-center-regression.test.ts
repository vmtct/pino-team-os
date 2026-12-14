import test from "node:test";
import assert from "node:assert/strict";
import {createRequire} from "node:module";
import {NextRequest} from "next/server";
import {middleware} from "../middleware";
import {BO_RETURN_HEADER,safeBoStagingReturnTo,boStagingReturnFromSearch} from "./bo-staging-return-to";
import {BO_SKELETON_HOST} from "./bo-skeleton-routing";
import {restoreBoAuthorizedCenter} from "../app/bo/components/registration/BoGlobalCenterPolicy";
import {scopedLearnerFetcher} from "../app/bo/components/registration/BoScopedLearnerRead";
import {handleBoOperationalReadRequest,type BoReadEnv} from "./bo-read-handler";
import type {BoAccessCoreBinding,BoAccessRequest} from "./bo-core";

const uid=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=uid(1),previous=uid(2),forbidden=uid(3);
const host="bo.staging.pinohouse.art",origin="https://"+host;
const headers={cookie:"pino_staff_password_session=fixture-only"};
const alias="/bo/learners?centerId="+center;
const canonical="/bo?module=students&centerId="+center;

test("PAP-2799: exact Staging Student alias retains Center, drops old navigation, keeps the existing auth presence gate",()=>{
  assert.equal(safeBoStagingReturnTo(alias+"&student="+uid(4)+"&detail="+uid(5)+"&utm_source=fixture"),canonical);
  for(const name of [host,BO_SKELETON_HOST]){
    for(const path of [alias,alias.replace("/learners?","/learners/?")]){
      const response=middleware(new NextRequest("https://"+name+path,{headers}));
      assert.equal(response.status,307);
      const target=new URL(response.headers.get("location")!);
      assert.equal(target.pathname+target.search,canonical);
      assert.equal(target.hostname,name);
    }
  }
  const login=middleware(new NextRequest(origin+alias));
  assert.equal(login.status,307);
  const loginUrl=new URL(login.headers.get("location")!);
  assert.equal(loginUrl.pathname,"/staff-login");
  assert.equal(boStagingReturnFromSearch(loginUrl.search),canonical);
  for(const name of [host,BO_SKELETON_HOST]){
    const bare=middleware(new NextRequest("https://"+name+"/bo/learners"));
    assert.equal(bare.headers.get("location"),"https://"+name+"/staff-login");
    assert.equal(bare.body,null);
  }
  const workerLogin=middleware(new NextRequest("https://"+BO_SKELETON_HOST+alias));
  assert.equal(workerLogin.headers.get("location"),"https://"+BO_SKELETON_HOST+"/staff-login");
  const admitted=middleware(new NextRequest(origin+canonical,{headers}));
  assert.equal(admitted.headers.get("x-middleware-request-"+BO_RETURN_HEADER),canonical);
  const prod=middleware(new NextRequest("https://bo.pinohouse.art"+alias,{headers}));
  assert.notEqual(prod.headers.get("location"),"https://bo.pinohouse.art"+canonical);
});

test("PAP-2799: explicit Center wins over old hint only after authorized discovery; malformed alias fails closed",()=>{
  assert.deepEqual(restoreBoAuthorizedCenter([center,previous],new URL(canonical,origin).search,previous),{selected:center,invalidExplicit:false});
  const bad=alias.replace(center,forbidden);
  assert.deepEqual(restoreBoAuthorizedCenter([center,previous],new URL(safeBoStagingReturnTo(bad)!,origin).search,previous),{selected:"",invalidExplicit:true});
  for(const p of ["/bo/learners?centerId=bad",alias+"&centerId="+previous,alias+"&module=parents"]){
    assert.equal(safeBoStagingReturnTo(p),null);
    assert.equal(middleware(new NextRequest(origin+p,{headers})).status,404);
  }
});

const {load}=createRequire(import.meta.url)("../public/bo-authority-source/school-adapters.js");
function fixtureBinding(){
  const requests:BoAccessRequest[]=[];
  const students=Array.from({length:108},(_,i)=>({id:uid(1000-i),displayName:"Synthetic "+i,activePaths:[],birthYear:null,status:"ACTIVE",houseMember:false}));
  const binding:BoAccessCoreBinding={async executeWithStaffPassword(request){
    requests.push(request);
    const scope=request.resource as {centerId?:string}|undefined;
    if(scope?.centerId!==center)return{status:403,requestId:"fixture-denied",body:{error:{code:"ACCESS_PERMISSION_DENIED"}}};
    const body=request.body as {limit?:number;beforeStudentId?:string}|undefined;
    const page=students.filter(s=>!body?.beforeStudentId||s.id<body.beforeStudentId).slice(0,body?.limit??100);
    return{status:200,requestId:"fixture-page",body:{data:page}};
  }};
  const env:BoReadEnv={PINO_BO_CORE:binding};
  const fetcher=(async(input:RequestInfo|URL,init?:RequestInit)=>{
    const request=new Request(new URL(String(input),origin),{method:init?.method??"GET",headers});
    return handleBoOperationalReadRequest(request,env,"learners");
  }) as typeof fetch;
  return {requests,students,env,fetcher};
}

test("PAP-2799: native School adapter through scoped fetcher and BFF reads all 108 synthetic Students in 100+8 pages",async()=>{
  const {requests,students,fetcher}=fixtureBinding();
  const rows=await load("students",scopedLearnerFetcher(fetcher,center),{centerId:center});
  assert.equal(rows.length,108);
  assert.deepEqual(rows.map((r:{id:string})=>r.id),students.map(s=>s.id));
  assert.deepEqual(requests,[{method:"GET",path:"learners",resource:{centerId:center},body:{limit:100}},
    {method:"GET",path:"learners",resource:{centerId:center},body:{limit:100,beforeStudentId:students[99]!.id}}]);
  await assert.rejects(()=>load("students",scopedLearnerFetcher(fetcher,forbidden),{centerId:forbidden}));
  assert.equal(requests.at(-1)?.resource?.centerId,forbidden);
  assert.equal(requests.length,3);
});

test("PAP-2799: malformed/ambiguous cursor rejected before Core and Open Studio cursor contract unchanged",async()=>{
  const {requests,env}=fixtureBinding();
  const base="/api/bo/learners?centerId="+center;
  for(const query of ["&beforeStudentId=bad","&beforeStudentId=", "&beforeStudentId="+uid(4)+"&beforeStudentId="+uid(5),"&beforeStudentId="+uid(4)+"&offset=100"]){
    const response=await handleBoOperationalReadRequest(new Request(origin+base+query,{headers}),env,"learners");
    assert.equal(response.status,400,query);
  }
  assert.equal(requests.length,0);
  const open="/api/bo/open-studio/learners?centerId="+center+"&limit=10&beforeStudentId="+uid(4);
  await handleBoOperationalReadRequest(new Request(origin+open,{headers}),env,"open-studio/learners");
  assert.deepEqual(requests,[{method:"GET",path:"open-studio/learners",resource:{centerId:center},body:{limit:10}}]);
});
