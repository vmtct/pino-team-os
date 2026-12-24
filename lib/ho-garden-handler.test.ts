import test from "node:test";
import assert from "node:assert/strict";
import {handleHoGardenRequest,type HoWorldEnv} from "./ho-garden-handler";
const base="https://ho.staging.pinohouse.art",path="/api/ho/pinoria/garden/items";
const calls:unknown[]=[];
function env(options:{founder?:boolean;grant?:boolean;binding?:boolean;configured?:boolean}={}):HoWorldEnv {
 const {founder=true,grant=true,binding=true,configured=true}=options;
 return {APP_ENV:configured?"staging":"production",HO_PILOT_FOUNDER_USER_IDS:"founder",PINO_BO_CORE:{
 async executeWithStaffPassword(request,token){
 if(token!=="valid")return {status:401,requestId:"qa",body:{error:{code:"AUTH_REQUIRED"}}};
 if(request.path==="ho/admission")return {status:founder?200:403,requestId:"qa",body:{data:{admitted:founder}}};
 assert.equal(request.path,"context");
 return {status:200,requestId:"qa",body:{data:{userId:founder?"founder":"manager",email:"qa@example.invalid",surface:"BO",entitled:true,permissionKeys:grant?["team.bo.access","pinoria.world.view","pinoria.world.manage"]:["team.bo.access"]}}};
 }},...(binding?{PINO_HO_WORLD_CORE:{async executeWithStaffPassword(r,token){calls.push({r,token});return {status:r.method==="POST"?201:200,requestId:"world-qa",body:{data:{}}}}}}:{})};
}
function req(method="GET",url=base+path,token="valid",b:unknown=undefined,key="create-qa-1"){return new Request(url,{method,headers:{origin:base,host:new URL(url).hostname,cookie:"pino_staff_password_session="+token,"content-type":"application/json","idempotency-key":key},body:b===undefined?undefined:JSON.stringify(b)});}

import {decideHostBoundary} from "./host-boundary";
const id="019a0000-0000-7000-8000-000000000001";
const prefix="/api/ho/pinoria/garden/";
const draft={key:"crop",kind:"CROP",name:"Crop",config:{},reason:"QA"};
test("Garden host, session, permission and private binding",async()=>{
  calls.length=0;
  for(const host of ["bo.staging.pinohouse.art","tos.staging.pinohouse.art","ho.pinohouse.art"])
    assert.equal(decideHostBoundary(host,path).action,"not_found");
  for(const options of [{founder:false},{grant:false},{configured:false},{binding:false}])
    assert.equal((await handleHoGardenRequest(req(),env(options))).status,options.configured===false?404:options.binding===false?503:403);
  assert.equal((await handleHoGardenRequest(req("GET",base+path,"expired"),env())).status,401);
  for(const suffix of ["?centerId=x","/x","/"+id+"/publish","/"])assert.equal((await handleHoGardenRequest(req("GET",base+path+suffix),env())).status,404);
  const noOrigin=req("POST",base+path,"valid",draft);noOrigin.headers.delete("origin");
  assert.equal((await handleHoGardenRequest(noOrigin,env())).status,403);
  for(const body of [{...draft,actorId:id},{after:id,reason:"x"},{after:5},[]])
    assert.equal((await handleHoGardenRequest(req("POST",base+path,"valid",body),env())).status,400);
  assert.equal((await handleHoGardenRequest(req("POST",base+path,"valid",draft,""),env())).status,400);
  assert.equal(calls.length,0);
});
test("Garden exact routes, pagination, RPC projection and revision",async()=>{
  const check=async(method:string,suffix:string,b?:object)=>{
    calls.length=0;
    const url=prefix+suffix;
    assert.equal(decideHostBoundary(new URL(base).host,url,method).action,"next",url);
    const response=await handleHoGardenRequest(req(method,base+url,"valid",b),env());
    assert.equal(response.status,method==="POST"?201:200);
    assert.equal(response.headers.get("cache-control"),"private, no-store");
    assert.deepEqual(calls,[{token:"valid",r:{method,path:"pinoria/garden/"+suffix,...(b?{body:b}:{}),...(b&&!("after" in b)?{idempotencyKey:"create-qa-1"}:{})}}]);
  };
  for(const key of ["items","roots"]){
    await check("GET",key);await check("GET",key+"/"+id);
    await check("POST",key,{after:id});await check("POST",key,{...draft,kind:key==="roots"?"LAYOUT":"CROP"});
    await check("PATCH",key+"/"+id,{expected:1,reason:"QA",name:"Garden",config:{}});
    for(const op of ["publish","retire"])await check("POST",key+"/"+id+"/"+op,{expected:2,reason:"QA"});
  }
  await check("GET","templates/"+id);await check("POST","templates/"+id,{worldVersion:2,reason:"QA"});
});

test("Visual V2 projects numeric Core capacity without flattening any lane",async()=>{
  const visual={schema:"pinoria.visual/2",renderer:2,width:1080,height:1920,slotsPerLane:5,
    lanes:[{x:0},{scale:1.2},{},{blur:0}],media:{},harvest:{motion:false}};
  const send=(config:object)=>handleHoGardenRequest(req("POST",base+prefix+"roots","valid",{...draft,kind:"LAYOUT",config}),env());
  calls.length=0;
  assert.equal((await send({...visual,lanes:[]})).status,400);
  assert.equal((await send({...visual,title:"x".repeat(65536)})).status,413);
  assert.equal(calls.length,0);
  assert.equal((await send(visual)).status,201);
  const call=calls[0] as {r:{body:{config:unknown}}};
  assert.deepEqual(call.r.body.config,{lanes:4,slotsPerLane:5,studioVisual:visual});
});
