import test from "node:test";
import assert from "node:assert/strict";
import {handleHoLearningSpaceRequest} from "./ho-learning-space-handler";
import type {HoWorldEnv} from "./ho-world-handler";
const base="https://ho.staging.pinohouse.art",path="/api/ho/learning-spaces",id="019d2170-0000-7000-8000-000000000001",center="019d2170-0000-7000-8000-000000000002",key="qa-space-attempt";
const body={centerId:center,code:"studio",displayName:"Studio",optimalConcurrentCapacity:8,hardConcurrentCapacity:null,status:"ACTIVE"};
const calls:unknown[]=[];
function env(o:{founder?:boolean;grant?:boolean;binding?:boolean;staging?:boolean;status?:number}={}):HoWorldEnv{
 return {APP_ENV:o.staging===false?"production":"staging",HO_PILOT_FOUNDER_USER_IDS:"founder",PINO_BO_CORE:{async executeWithStaffPassword(r,token){
 if(token!=="valid")return {status:401,requestId:"qa",body:{error:{code:"AUTH_REQUIRED"}}};
 if(r.path==="ho/admission")return {status:o.founder===false?403:200,requestId:"qa",body:{data:{admitted:o.founder!==false}}};
 assert.equal(r.path,"context");return {status:200,requestId:"qa",body:{data:{userId:o.founder===false?"manager":"founder",email:"qa@example.invalid",surface:"BO",entitled:true,permissionKeys:o.grant===false?["team.bo.access"]:["team.bo.access","delivery.schedule.manage"]}}};
 }},...(o.binding===false?{}:{PINO_HO_WORLD_CORE:{async executeWithStaffPassword(r,token){calls.push({r,token});return {status:o.status??(r.method==="POST"?201:200),requestId:"space-qa",body:o.status?{error:{message:"private diagnostic"}}:{data:{}}};}}})};
}
function req(suffix="",method="GET",b?:unknown,opts:{host?:string;token?:string;origin?:string;key?:string}={}){
 const host=opts.host??base;
 return new Request(host+path+suffix,{method,headers:{host:new URL(host).hostname,cookie:"pino_staff_password_session="+(opts.token??"valid"),...(method==="GET"?{}:{origin:opts.origin??host,"content-type":"application/json","idempotency-key":opts.key??key})},body:b===undefined?undefined:JSON.stringify(b)});
}
test("exact read namespace, query and private RPC",async()=>{
 calls.length=0;for(const s of ["?limit=100","/"+id,"/"+id+"/classes?limit=100","/"+id+"/history?after="+id])assert.equal((await handleHoLearningSpaceRequest(req(s),env())).status,200);
 assert.deepEqual(calls.map(x=>(x as {r:{path:string}}).r.path),["ho/learning-spaces?limit=100","ho/learning-spaces/"+id,"ho/learning-spaces/"+id+"/classes?limit=100","ho/learning-spaces/"+id+"/history?after="+id]);calls.length=0;
 for(const s of ["/bad","/"+id+"/extra","?limit=101","?limit=1&limit=2","?unknown=x","/"+id+"?q=x"])assert.ok([400,404].includes((await handleHoLearningSpaceRequest(req(s),env())).status));assert.equal(calls.length,0);
});
test("exact commands, origin, no-store and typed conflict",async()=>{
 calls.length=0;const r=await handleHoLearningSpaceRequest(req("","POST",body),env());assert.equal(r.status,201);assert.equal(r.headers.get("cache-control"),"private, no-store");
 assert.equal((await handleHoLearningSpaceRequest(req("/"+id,"PATCH",{...body,expectedVersion:1}),env())).status,200);
 assert.equal((await handleHoLearningSpaceRequest(req("/"+id,"DELETE",{centerId:center,expectedVersion:2}),env())).status,200);
 assert.deepEqual(calls,[{r:{method:"POST",path:"ho/learning-spaces",body,idempotencyKey:key},token:"valid"},{r:{method:"PATCH",path:"ho/learning-spaces/"+id,body:{...body,expectedVersion:1},idempotencyKey:key},token:"valid"},{r:{method:"DELETE",path:"ho/learning-spaces/"+id,body:{centerId:center,expectedVersion:2},idempotencyKey:key},token:"valid"}]);
 const conflict=await handleHoLearningSpaceRequest(req("/"+id,"PATCH",{...body,expectedVersion:1}),env({status:409}));assert.equal(conflict.status,409);assert.ok(!(await conflict.text()).includes("private diagnostic"));
});
test("Founder, permission, host, session and invalid bodies fail closed",async()=>{
 calls.length=0;for(const [o,s] of [[{founder:false},403],[{grant:false},403],[{binding:false},503],[{staging:false},404]] as const)assert.equal((await handleHoLearningSpaceRequest(req("","POST",body),env(o))).status,s);
 assert.equal((await handleHoLearningSpaceRequest(req("","GET",undefined,{token:"expired"}),env())).status,401);
 for(const host of ["https://bo.staging.pinohouse.art","https://tos.staging.pinohouse.art","https://ho.pinohouse.art"])assert.equal((await handleHoLearningSpaceRequest(req("","GET",undefined,{host}),env())).status,404);
 assert.equal((await handleHoLearningSpaceRequest(req("","POST",body,{origin:"https://other.invalid"}),env())).status,403);
 assert.equal((await handleHoLearningSpaceRequest(req("","POST",body,{key:""}),env())).status,400);
 for(const b of [{...body,resource:"x"},{...body,optimalConcurrentCapacity:0},{...body,hardConcurrentCapacity:2},{...body,status:"UNKNOWN"}])assert.equal((await handleHoLearningSpaceRequest(req("","POST",b),env())).status,400);
 assert.equal((await handleHoLearningSpaceRequest(req("","POST",{...body,displayName:"a".repeat(5000)}),env())).status,413);assert.equal(calls.length,0);
});

import {createM11SpaceFetcher,SPACE_ACTOR_HEADER} from "./ho-learning-space-contract";
import {decideHoProductionIngress,safeHoProductionReturnTo} from "./ho-production-admission";
test("PAP-2715 Learning Space exact candidate, actor and native operations only",async()=>{
 const origin="https://ho.pinohouse.art",baseEnv=env();
 const prod={...baseEnv,APP_ENV:"production",HO_PRODUCTION_ADMISSION:"enabled",HO_PRODUCTION_FOUNDER_USER_IDS:id,HO_PRODUCTION_NATIVE_BE:"m11-native-be-v1",PAP2715_HO_PRODUCTION_COMPATIBILITY:"pap2715-v1",PAP2715_HO_PRODUCTION_FOUNDER_ID:id,PAP2715_CORE_COMPATIBILITY_TREE:"861bb50f1b5385da2658549da1801cfb7aecfbd6",PINO_BO_CORE:{async executeWithStaffPassword(r:any,t:string){const result=await baseEnv.PINO_BO_CORE!.executeWithStaffPassword!(r,t);if(r.path==="context"&&result.status===200){const data=(result.body as any).data;return {...result,body:{data:{...data,userId:id}}}}return result;}}};
 const make=(suffix="",method="GET",b?:unknown,extra:Record<string,string>={})=>new Request(origin+path+suffix,{method,headers:{host:"ho.pinohouse.art",cookie:"pino_staff_password_session=valid",[SPACE_ACTOR_HEADER]:id,...(method==="GET"?{}:{origin,"content-type":"application/json","idempotency-key":key}),...extra},body:b===undefined?undefined:JSON.stringify(b)});
 calls.length=0;
 for(const e of [{...prod,PAP2715_CORE_COMPATIBILITY_TREE:"old"},{...prod,PAP2715_HO_PRODUCTION_COMPATIBILITY:""},{...prod,HO_PRODUCTION_FOUNDER_USER_IDS:id+","+center}])assert.equal((await handleHoLearningSpaceRequest(make(),e)).status,404);
 for(const r of [make("","GET",undefined,{[SPACE_ACTOR_HEADER]:center}),make("","GET",undefined,{"sec-fetch-site":"cross-site"}),make("","GET",undefined,{"x-pino-staging-core-version":"mock"}),make("?unknown=x"),make("/"+id+"/classes","PATCH",body),make("","POST",body,{origin:"https://evil.invalid"}),make("","POST",body,{"idempotency-key":""})])assert.equal((await handleHoLearningSpaceRequest(r,prod)).status,404);
 assert.equal(calls.length,0);
 assert.equal(decideHoProductionIngress(new Request(origin+"/ho/learning-spaces",{headers:{host:"ho.pinohouse.art"}}),{...prod,PAP2715_HO_PRODUCTION_COMPATIBILITY:""}),"application");
 assert.equal(safeHoProductionReturnTo("/ho/learning-spaces?record="+id,false,true),"/ho/learning-spaces?record="+id);
 assert.equal(safeHoProductionReturnTo("/ho/learning-spaces?record=mock",false,true),null);
 for(const r of [make("?limit=100"),make("/"+id),make("/"+id+"/history?limit=25"),make("/"+id+"/classes?limit=25"),make("","POST",body),make("/"+id,"PATCH",{...body,expectedVersion:1}),make("/"+id,"DELETE",{centerId:center,expectedVersion:2})])assert.ok([200,201].includes((await handleHoLearningSpaceRequest(r,prod)).status));
 assert.equal(calls.length,7);
 let hits=0;const fetcher=createM11SpaceFetcher(id,async(input,init)=>{hits++;assert.equal(new URL(String(input)).origin,origin);assert.equal(init?.redirect,"error");assert.equal(new Headers(init?.headers).get(SPACE_ACTOR_HEADER),String(input).includes("/api/bo/centers")?null:id);return Response.json({data:[]})});
 await fetcher(path+"?limit=100");await fetcher("/api/bo/centers");await assert.rejects(fetcher("https://evil.invalid"+path));await assert.rejects(fetcher("/api/bo/staffs"));await assert.rejects(fetcher(path,{headers:{[SPACE_ACTOR_HEADER]:center}}));assert.equal(hits,2);
});
