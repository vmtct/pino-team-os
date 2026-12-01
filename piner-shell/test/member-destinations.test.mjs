import assert from "node:assert/strict";
import {test} from "node:test";
import {getShellAdapter,parseRoute} from "../src/adapter.mjs";
import {renderHtml} from "../src/view.mjs";

const sample={
 person:{displayName:"Piner mẫu <QA>",code:"PERSON-MOCK-001"},
 worldAvatarHtml:'<div data-renderer="world-avatar"></div>',
 wardrobe:[{image:"/sample.png",name:"Trang phục mẫu",slot:"Trang phục"}],
 banners:[{image:"/sample.png",title:"Banner mẫu"},{image:"/sample.png",title:"Banner thứ hai"}]
};
const chrome={students:[{id:"PERSON-MOCK-001",label:"Piner mẫu"}],selectedId:"PERSON-MOCK-001",studentState:"ready"};
const view=(path,memberChrome,memberDestinations=sample)=>renderHtml(parseRoute(path),getShellAdapter(),{memberChrome,memberDestinations});

test("PAP-2457 renders both synthetic destinations inside the existing program chrome",()=>{
 for(const path of ["/piner/house","/piner/mytime"]){
  const html=view(path,chrome);
  assert.equal((html.match(/data-tab=/g)||[]).length,4);
  assert.match(html,/data-sign-out/);
  assert.match(html,/href="#my-profile"/);
  assert.match(html,/href="#pinoria-avatar"/);
  assert.match(html,/data-renderer="world-avatar"/);
  assert.equal((html.match(/data-pinoria-view=/g)||[]).length,3);
  assert.match(html,/Piner mẫu &lt;QA&gt;/);
  assert.equal((html.match(/type="password"/g)||[]).length,3);
  assert.doesNotMatch(html,/<input[^>]+name=/);
  assert.match(html,/href="https:\/\/zalo\.me\/0374686860"/);
 }
});

test("PAP-2459 Staging own profile keeps review gate and never selects a mock account",async()=>{
 const {default:staging}=await import("../src/staging-worker.mjs");
 const origin="https://app.staging.pinohouse.art";
 const calls=[];
 let profile={data:{displayName:"Own QA <Parent>",code:null}};
 let status=200;
 const env={
  APP_ENV:"staging",PINER_MEMBER_DESTINATIONS_REVIEW_ENABLED:"true",PINER_OWN_PROFILE_READ_ENABLED:"true",
  PINER_SYNTHETIC_REVIEW:{verifyMemberDestinations:async request=>({allowed:true,program:new URL(request.url).pathname.split("/")[2]})},
  AFTERSCHOOL_PIN_WORKER:{fetch:async request=>{
   const p=new URL(request.url).pathname;calls.push(p);
   if(p.endsWith("/own-profile"))return Response.json(profile,{status});
   return Response.json({data:p.endsWith("/students")?[{id:"synthetic-child",displayName:"QA Child"}]:{authenticated:true,expiresAt:"2099-01-01T00:00:00Z"}});
  }}
 };
 const request=(path,signed=true)=>new Request(origin+path,{headers:signed?{cookie:"__Host-PINO_AFTERSCHOOL=synthetic"}:{}});
 for(const program of ["house","mytime"]){
  const response=await staging.fetch(request("/piner/"+program),env);
  assert.equal(response.status,200);
  const html=await response.text();
  assert.match(html,/Own QA &lt;Parent&gt;/);
  assert.match(html,/Chưa có mã/);
  assert.match(html,/Đổi PIN chưa khả dụng/);
  assert.match(html,/data-member-destinations="true"/);
  assert.doesNotMatch(html,/Hồ sơ mẫu|data-demo-pin|PERSON-MOCK-001<\/dd>/);
  assert.equal(response.headers.get("Vary"),"Cookie");
 }
 assert.equal(calls.filter(p=>p.endsWith("/own-profile")).length,2);
 status=503;
 const failure=await staging.fetch(request("/piner/house"),env);
 const failedHtml=await failure.text();
 assert.match(failedHtml,/Chưa tải được hồ sơ/);
 assert.doesNotMatch(failedHtml,/Hồ sơ mẫu|Own QA|data-demo-pin/);
 status=200;profile={data:{displayName:null,code:null}};
 assert.match(await (await staging.fetch(request("/piner/house"),env)).text(),/Chưa có thông tin/);
 calls.length=0;
 const off=await staging.fetch(request("/piner/house"),{...env,PINER_OWN_PROFILE_READ_ENABLED:"false"});
 assert.match(await off.text(),/Hồ sơ mẫu/);
 assert.ok(!calls.some(p=>p.endsWith("/own-profile")));
 const denied=await staging.fetch(request("/piner/house"),{...env,PINER_SYNTHETIC_REVIEW:{verifyMemberDestinations:async()=>({allowed:false})}});
 assert.doesNotMatch(await denied.text(),/data-member-destinations="true"/);
 assert.ok(!calls.some(p=>p.endsWith("/own-profile")));
 assert.equal((await staging.fetch(request("/piner/house",false),env)).status,302);
});

test("PAP-2457 fixture stays absent on launcher, ordinary member and live member routes",()=>{
 for(const html of [view("/piner",chrome),view("/piner/house",null),view("/piner/house",chrome,null),view("/piner/mytime",{...chrome,runtime:true})]){
  assert.doesNotMatch(html,/data-member-destinations|data-demo-pin|#pinoria-avatar|PERSON-MOCK-001<\/dd>/);
 }
});
