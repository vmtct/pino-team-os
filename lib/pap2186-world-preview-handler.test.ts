import test from "node:test";
import assert from "node:assert/strict";
import {Buffer} from "node:buffer";
import {handleBoAvatarWorldRequest,isBoAvatarWorldPath,type BoAvatarWorldEnv} from "./bo-avatar-world-handler";
import type {BoAccessRequest} from "./bo-core";
const id=(n:number)=>"01a194f0-9bd0-7896-89a0-"+n.toString(16).padStart(12,"0");
const selfId=id(1),centerId=id(2),path="pinoria/avatars/"+selfId+"/world/preview",mediaPath=path+"/media";
const binding={revision:{selfId,centerId,selfVersion:3,loadoutVersion:4,setVersion:2,setItemId:null,membershipRevision:null},fingerprint:"a".repeat(64),target:{kind:"slot",slot:"HAIR",itemId:id(3)}};
const bytes=Buffer.from([137,80,78,71,13,10,26,10,1]);
const media={data:{mimeType:"image/png",byteSize:bytes.length,bytesBase64:bytes.toString("base64")}};
function fixture(status=200,body:unknown=media){
 const calls:{request:BoAccessRequest;token:string}[]=[];
 const env={PINO_BO_CORE:{async executeWithStaffPassword(request:BoAccessRequest,token:string){calls.push({request,token});return {status,body,requestId:"synthetic-preview"}}}} as BoAvatarWorldEnv;
 return {calls,env};
}
const url=(p:string)=>"https://bo.staging.pinohouse.art/api/bo/"+p+"?centerId="+centerId;
function req(p:string,frame:unknown=undefined,opts:{method?:string;url?:string;anon?:boolean;extra?:Record<string,string>}={}){
 return new Request(opts.url??url(p),{method:opts.method??"GET",headers:{...(opts.anon?{}:{cookie:"pino_staff_password_session=synthetic-test-token"}),...(frame===undefined?{}:{"x-pino-world-frame":typeof frame==="string"?frame:JSON.stringify(frame)}),...opts.extra}});
}
test("PAP-2186 descriptor and media are exact BO read contracts; media uses existing private byte validator",async()=>{
 const d=fixture(200,{data:{revision:binding.revision,fingerprint:binding.fingerprint,ready:true,layers:[],renderStack:[]}});
 assert.equal(isBoAvatarWorldPath(path),true);assert.equal(isBoAvatarWorldPath(mediaPath),true);assert.equal(isBoAvatarWorldPath(mediaPath+"/extra"),false);
 const descriptor=await handleBoAvatarWorldRequest(req(path),d.env,path);
 assert.equal(descriptor.status,200);assert.equal(descriptor.headers.get("cache-control"),"no-store");assert.deepEqual(d.calls[0]?.request,{method:"GET",path,resource:{centerId}});
 const f=fixture(),result=await handleBoAvatarWorldRequest(req(mediaPath,binding),f.env,mediaPath);
 assert.equal(result.status,200);assert.equal(result.headers.get("cache-control"),"private, no-store, max-age=0");assert.equal(result.headers.get("x-content-type-options"),"nosniff");assert.equal(result.headers.get("content-type"),"image/png");
 assert.deepEqual(Buffer.from(await result.arrayBuffer()),bytes);
 assert.deepEqual(f.calls[0]?.request,{method:"GET",path:mediaPath,resource:{centerId},body:binding});
 const set={...binding,revision:{...binding.revision,setItemId:id(4),membershipRevision:1},target:{...binding.target,kind:"setMember",index:0}};
 const g=fixture();assert.equal((await handleBoAvatarWorldRequest(req(mediaPath,set),g.env,mediaPath)).status,200);assert.deepEqual(g.calls[0]?.request.body,set);
});
test("PAP-2186 malformed, overposted, wrong scope and non-read input never reaches Core",async()=>{
 const f=fixture();
 for(const bad of [undefined,"not-json",{...binding,key:"private"},{...binding,revision:{...binding.revision,centerId:id(99)}},{...binding,revision:{...binding.revision,selfId:id(99)}},{...binding,revision:{...binding.revision,setVersion:"2"}},{...binding,target:{...binding.target,assetKey:"private"}},{...binding,target:{...binding.target,slot:"BODY"}},{...binding,fingerprint:"bad"}]){
  assert.equal((await handleBoAvatarWorldRequest(req(mediaPath,bad),f.env,mediaPath)).status,400);
 }
 for(const u of [url(mediaPath)+"&centerId="+centerId,url(mediaPath)+"&key=private"])assert.equal((await handleBoAvatarWorldRequest(req(mediaPath,binding,{url:u}),f.env,mediaPath)).status,400);
 assert.equal((await handleBoAvatarWorldRequest(req(mediaPath,binding,{method:"POST"}),f.env,mediaPath)).status,405);
 assert.equal((await handleBoAvatarWorldRequest(req(path,binding),f.env,path)).status,400);
 assert.equal((await handleBoAvatarWorldRequest(req(mediaPath,binding,{extra:{"idempotency-key":"unexpected"}}),f.env,mediaPath)).status,400);
 assert.equal((await handleBoAvatarWorldRequest(req(mediaPath,binding,{anon:true}),f.env,mediaPath)).status,401);
 assert.equal(f.calls.length,0);
});
test("PAP-2186 upstream denied/stale and invalid bytes never become a successful image",async()=>{
 for(const status of [403,404,409,503]){const f=fixture(status,{error:{code:"TEST_DENIAL"}}),r=await handleBoAvatarWorldRequest(req(mediaPath,binding),f.env,mediaPath);assert.equal(r.status,status);}
 for(const bad of [{data:{...media.data,byteSize:99}},{data:{...media.data,mimeType:"text/html"}},{data:{...media.data,bytesBase64:"AA=="}}]){
  const f=fixture(200,bad);assert.equal((await handleBoAvatarWorldRequest(req(mediaPath,binding),f.env,mediaPath)).status,502);
 }
});
