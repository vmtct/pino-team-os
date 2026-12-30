import assert from "node:assert/strict";
import test from "node:test";
import {BO_STAGING_HOSTNAME,HO_STAGING_HOSTNAME,decideHostBoundary} from "./host-boundary";
import {handleHoTvAds,type HoTvAdsEnv} from "./ho-tv-ads-facade";
import {parseHoTvAds,InvalidAdsRequest} from "./ho-tv-ads-contract";
const centerId="019b1126-0001-7000-8000-000000000001",policyRef="tvp2-house-ambient-"+centerId;
const target={centerId,policyRef},root="/api/ho/pinoria/tv-ads/house/",host=HO_STAGING_HOSTNAME,origin="https://"+host;
const calls:unknown[]=[];
function env(founder=true,status=200):HoTvAdsEnv{return {
 APP_ENV:"staging",HO_PILOT_FOUNDER_USER_IDS:"founder",
 PINO_BO_CORE:{async executeWithStaffPassword(request,token){
 if(token!=="valid")return {status:401,requestId:"auth",body:{error:{code:"AUTH_REQUIRED"}}};
 if(request.path==="context")return {status:200,requestId:"ctx",body:{data:{userId:founder?"founder":"manager",email:"synthetic@example.invalid",surface:"BO",entitled:true,permissionKeys:["team.bo.access"]}}};
 assert.equal(request.path,"ho/admission");return {status:founder?200:403,requestId:"gate",body:{data:{admitted:founder}}};
 }},
 PINO_CORE:{async executeWithStaffPassword(request,token){calls.push({request,token});return {status,requestId:"core-id",body:{data:{revision:1}}}}}
}}
function req(action:string,method="GET",body?:unknown,from=origin):Request{
 return new Request(origin+root+action+(method==="GET"?"?"+new URLSearchParams(target):""),{method,headers:{host,origin:from,cookie:"pino_staff_password_session=valid","content-type":"application/json"},...(body===undefined?{}:{body:JSON.stringify(body)})});
}
test("exact HO Staging methods only",()=>{for(const action of ["head","publish","publish-playlist","upload-chunk","withdraw","rollback"]){const method=action==="head"?"GET":"POST";assert.equal(decideHostBoundary(host,root+action,method).action,"next");assert.equal(decideHostBoundary(BO_STAGING_HOSTNAME,root+action,method).action,"not_found");assert.equal(decideHostBoundary(host,root+action,method==="GET"?"POST":"GET").action,"not_found")}assert.equal(decideHostBoundary(host,root+"next","GET").action,"not_found")});
test("head and publish forward validated target with Founder credential",async()=>{calls.length=0;const publish={...target,expectedRevision:0,pngBase64:"synthetic",approved:true,startMs:1,endMs:2};assert.equal((await handleHoTvAds(req("head"),env())).status,200);assert.equal((await handleHoTvAds(req("publish","POST",publish),env())).status,200);assert.deepEqual(calls,[{request:{method:"GET",path:"pinoria/tv-ads/house/head",body:target},token:"valid"},{request:{method:"POST",path:"pinoria/tv-ads/house/publish",body:publish},token:"valid"}])});
test("Core denied status preserved; no unauthorized proxy calls",async()=>{calls.length=0;assert.equal((await handleHoTvAds(req("head"),env(true,403))).status,403);assert.equal((await handleHoTvAds(req("head"),env(false))).status,403);assert.equal((await handleHoTvAds(req("withdraw","POST",{...target,expectedRevision:1},"https://elsewhere.invalid"),env())).status,403);assert.equal((await handleHoTvAds(req("head"),{...env(),APP_ENV:"production"})).status,404);assert.equal(calls.length,1)});
test("duplicate query, wildcard target and surplus body rejected",async()=>{assert.throws(()=>parseHoTvAds(new URL(origin+root+"head?"+new URLSearchParams(target)+"&centerId="+centerId),"GET"),InvalidAdsRequest);assert.equal((await handleHoTvAds(req("withdraw","POST",{...target,policyRef:"fake",expectedRevision:1}),env())).status,400);assert.equal((await handleHoTvAds(req("withdraw","POST",{...target,expectedRevision:1,extra:true}),env())).status,400)});
