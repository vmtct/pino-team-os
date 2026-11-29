import test from "node:test";
import assert from "node:assert/strict";
import staging from "../src/staging-worker.mjs";
import {privateMediaPath} from "../src/private-portfolio-gateway.mjs";
const origin="https://app.staging.pinohouse.art",prefix="/api/piner/portfolio";
const student="01900000-0000-7000-8000-000000000001",post="01900000-0000-7000-8000-000000000002",attachment="01900000-0000-7000-8000-000000000003";
const item={postId:post,editorialVersion:2,caption:"Published memory",occurredAt:"2026-11-01T00:00:00.000Z",media:[{attachmentId:attachment,position:1}]};
const list=prefix+"/list?program=AFTERSCHOOL&studentId="+student+"&limit=10";
const req=(path,headers={},method="GET")=>new Request(origin+path,{method,headers:{cookie:"__Host-PINO_AFTERSCHOOL=fixture-only","sec-fetch-site":"same-origin","sec-fetch-mode":"cors","sec-fetch-dest":"empty",...headers}});
function fixture({subjects=[{id:student,displayName:"Historical learner"}],reply,subjectStatus=200}={}){
 const calls=[],pin=[];
 return {calls,pin,env:{APP_ENV:"staging",PINER_PRIVATE_PORTFOLIO_ENABLED:"true",PINER_PRIVATE_PORTFOLIO_IDENTITY:{async fetch(r){calls.push(r);if(r.url.endsWith("/subjects"))return Response.json({data:subjects},{status:subjectStatus});return reply?reply(r):Response.json({data:r.url.includes("/detail?")?item:{items:[item],nextCursor:null}});}},AFTERSCHOOL_PIN_WORKER:{async fetch(r){pin.push(r.url);return Response.json({data:r.url.endsWith("/session")?{authenticated:true,expiresAt:"2099-01-01T00:00:00.000Z"}:[{id:student,displayName:"General students must not replace historical"}]});}},PINER_BRAND_R2:{get(){throw Error("Unexpected asset fallback");}}}};
}
test("admission default-off, production, wrong host and missing binding are terminal before services",async()=>{
 for(const patch of [{PINER_PRIVATE_PORTFOLIO_ENABLED:undefined},{PINER_PRIVATE_PORTFOLIO_ENABLED:"false"},{APP_ENV:"production"},{PINER_PRIVATE_PORTFOLIO_IDENTITY:undefined}]){
  const f=fixture();Object.assign(f.env,patch);const r=await staging.fetch(req(list),f.env);assert.equal(r.status,503);assert.equal(f.calls.length+f.pin.length,0);
 }
 const f=fixture();assert.equal((await staging.fetch(new Request("https://app.pinohouse.art"+list),f.env)).status,503);assert.equal(f.calls.length+f.pin.length,0);
});
test("all unknown or malformed private prefixes stay terminal",async()=>{
 for(const path of [prefix,prefix+"/",prefix+"/unknown",prefix+"-unknown",prefix+"Xlist",prefix+"Xsubjects",prefix+"/subjects?",prefix+"/subjects?x=1",prefix+"/%73ubjects","/api/piner/%70ortfolio/subjects","/api/piner/Portfolio/subjects"]){const f=fixture();const r=await staging.fetch(req(path),f.env);assert.equal(r.status,400,path);assert.equal(f.calls.length+f.pin.length,0);}
});
test("configured reader with missing binding cannot downgrade to synthetic shell or run session auth",async()=>{
 const f=fixture();delete f.env.PINER_PRIVATE_PORTFOLIO_IDENTITY;f.env.PINER_SYNTHETIC_REVIEW_ENABLED="true";
 assert.equal((await staging.fetch(req("/piner/house"),f.env)).status,503);assert.equal(f.pin.length,0);assert.equal(f.calls.length,0);
});
test("exact query, cursor, UUIDv7, media grammar and GET only",async()=>{
 const bad=[list+"&limit=1",list+"&personId="+student,list.replace("limit=10","limit=11"),list.replace("limit=10","limit=01"),list.replace(student,student.toUpperCase().replace("019","ABC")),list+"&cursorPostId="+post,list+"&cursorPostId="+post+"&cursorOccurredAt=2026-11-01&cursorEditorialVersion=2",prefix+"/list?program=MYTIME&studentId="+student+"&limit=10",prefix+"/detail?program=MYTIME&postId="+post+"&limit=1",prefix+"/media/MYTIME/"+post+"/1/"+attachment,prefix+"/media/MYTIME/"+post+"/02/"+attachment,prefix+"/media/MYTIME/"+post+"/9007199254740992/"+attachment,prefix+"/media/MYTIME/"+post+"/2/"+attachment+"?x=1"];
 for(const path of bad){const f=fixture();assert.equal((await staging.fetch(req(path),f.env)).status,400,path);assert.equal(f.calls.length,0);}
 for(const method of ["POST","HEAD","PUT"]){const f=fixture();assert.equal((await staging.fetch(req(list,{},method),f.env)).status,405);assert.equal(f.calls.length,0);}
 const f=fixture({reply:()=>Response.json({data:{items:[],nextCursor:null}})});
 assert.equal((await staging.fetch(req(list+"&cursorPostId="+post+"&cursorOccurredAt=2026-11-01T00%3A00%3A00.000Z&cursorEditorialVersion=2"),f.env)).status,200);
});
test("original metadata, optional Origin and platform IP preserved with no caller forwarding headers",async()=>{
 for(const originHeader of [undefined,origin]){
  const f=fixture();const h={"cf-connecting-ip":"192.0.2.1","x-forwarded-for":"evil","authorization":"Bearer untrusted",...(originHeader?{origin:originHeader}:{})};
  assert.equal((await staging.fetch(req(list,h),f.env)).status,200);
  for(const r of f.calls){assert.equal(r.redirect,"manual");assert.equal(r.headers.get("cookie"),"__Host-PINO_AFTERSCHOOL=fixture-only");assert.equal(r.headers.get("origin"),originHeader??null);assert.equal(r.headers.get("cf-connecting-ip"),"192.0.2.1");assert.equal(r.headers.get("sec-fetch-mode"),"cors");assert.equal(r.headers.get("sec-fetch-dest"),"empty");assert.equal(r.headers.get("sec-fetch-site"),"same-origin");assert.equal(r.headers.get("authorization"),null);assert.equal(r.headers.get("x-forwarded-for"),null);}
 }
 const f=fixture();assert.equal((await staging.fetch(req(list,{origin:"https://evil.invalid"}),f.env)).status,403);assert.equal(f.calls.length,0);
});
test("only subjects accepts direct original navigation; absent metadata never synthesized",async()=>{
 const direct={"sec-fetch-site":"none","sec-fetch-mode":"navigate","sec-fetch-dest":"document"};
 const f=fixture();assert.equal((await staging.fetch(req(prefix+"/subjects",direct),f.env)).status,200);
 for(const path of [list,prefix+"/detail?program=MYTIME&postId="+post,prefix+"/media/MYTIME/"+post+"/2/"+attachment])assert.equal((await staging.fetch(req(path,direct),f.env)).status,403);
 assert.equal(f.calls.length,1);
 assert.equal((await staging.fetch(new Request(origin+prefix+"/subjects"),f.env)).status,403);
});
test("server subject scope rejects arbitrary student before list and projects exact protected links",async()=>{
 const f=fixture();const response=await staging.fetch(req(list),f.env),page=await response.json();assert.equal(response.status,200);
 assert.equal(page.model.profileKey,student);assert.equal(page.model.posts[0].editorialVersion,2);assert.equal(page.model.posts[0].occurredAt,item.occurredAt);assert.equal(page.model.posts[0].media[0].src,privateMediaPath({space:"house",studentId:student,postId:post,editorialVersion:2,attachmentId:attachment}));assert.equal(page.nextCursor,null);
 assert.match(response.headers.get("cache-control"),/no-store, no-transform/);assert.equal(response.headers.get("vary"),"Cookie");
 const denied=fixture({subjects:[]});assert.equal((await staging.fetch(req(list),denied.env)).status,403);assert.equal(denied.calls.length,1);
});
test("detail uses exact target and MyTime server Identity scope without arbitrary student",async()=>{
 const f=fixture();const r=await staging.fetch(req(prefix+"/detail?program=MYTIME&postId="+post),f.env),p=await r.json();assert.equal(r.status,200);assert.equal(p.model.space,"mytime");assert.equal(p.model.profileKey,null);assert.equal(p.model.posts.length,1);assert.equal(p.nextCursor,null);assert.equal(f.calls.length,1);
 const bad=fixture({reply:()=>Response.json({data:{...item,postId:attachment}})});assert.equal((await staging.fetch(req(prefix+"/detail?program=MYTIME&postId="+post),bad.env)).status,500);
});
test("MyTime self list/detail never depend on Students, subjects or the general PIN API",async()=>{
 const f=fixture({subjects:[],subjectStatus:403});
 for(const path of [prefix+"/list?program=MYTIME&limit=10",prefix+"/detail?program=MYTIME&postId="+post]){
  const r=await staging.fetch(req(path),f.env);assert.equal(r.status,200);const p=await r.json();assert.equal(p.model.profileKey,null);assert.equal(p.model.space,"mytime");assert.equal(p.model.posts[0].media[0].src,prefix+"/media/MYTIME/"+post+"/2/"+attachment);
 }
 assert.equal(f.calls.length,2);assert.equal(f.pin.length,0);assert.ok(f.calls.every(r=>!r.url.includes("subjects")));
 const general=await staging.fetch(req("/api/piner/afterschool/students"),f.env);assert.equal(general.status,200);assert.match(await general.text(),/General students must not replace historical/);assert.equal(f.pin.length,1);
});
test("malformed DTOs and upstream errors never leak body, arbitrary headers, redirects or cookies",async()=>{
 for(const reply of [()=>Response.json({data:{items:[{...item,secret:"do-not-leak"}],nextCursor:null}}),()=>new Response("do-not-leak",{status:302,headers:{Location:"https://secret.invalid","Set-Cookie":"secret", "X-Secret":"secret"}}),()=>new Response("do-not-leak",{status:403})]){
  const f=fixture({reply});const r=await staging.fetch(req(list),f.env);assert.notEqual(r.status,200);assert.doesNotMatch(await r.text(),/do-not-leak|secret/);for(const h of ["location","set-cookie","x-secret"])assert.equal(r.headers.get(h),null);
 }
});
test("media returns allowlisted fresh bytes only, never upstream cache/redirect headers",async()=>{
 for(const mime of ["image/png","image/jpeg","image/webp","image/svg+xml"]){
  const f=fixture({reply:()=>new Response("bytes",{headers:{"Content-Type":mime,"Set-Cookie":"secret","Location":"https://secret.invalid","ETag":"cached"}})});
  const path=prefix+"/media/MYTIME/"+post+"/2/"+attachment;
  for(let n=0;n<2;n++){const r=await staging.fetch(req(path),f.env);assert.equal(r.status,mime==="image/svg+xml"?500:200);assert.match(r.headers.get("cache-control"),/no-store/);assert.equal(r.headers.get("x-content-type-options"),"nosniff");for(const h of ["set-cookie","location","etag"])assert.equal(r.headers.get(h),null);}
  assert.equal(f.calls.length,2);
 }
});
test("admitted exact four SSR pages expose marker and dedicated slot, historical subjects only",async()=>{
 for(const path of ["/piner/house","/piner/house/grid","/piner/mytime","/piner/mytime/grid"]){const f=fixture();const r=await staging.fetch(req(path,{"sec-fetch-site":"none","sec-fetch-mode":"navigate","sec-fetch-dest":"document"}),f.env),html=await r.text();assert.equal(r.status,200);assert.match(html,/data-private-portfolio-admitted="true"/);assert.match(html,/data-private-portfolio-slot/);assert.doesNotMatch(html,/General students|Published memory|static-review/);assert.ok(f.pin.every(x=>x.endsWith("/session")));assert.ok(f.calls.every(x=>x.url.endsWith("/subjects")));if(path.includes("house"))assert.match(html,/Historical learner/);}
 for(const path of ["/","/piner/house/","/piner/house/reels","/piner/house/community","/piner/mytime/reels"]){const f=fixture();const html=await(await staging.fetch(req(path),f.env)).text();assert.doesNotMatch(html,/data-private-portfolio-admitted|data-private-portfolio-slot/);assert.equal(f.calls.length,0);}
});
test("empty, malformed or unavailable historical subjects never revert to general students or samples",async()=>{
 for(const options of [{subjects:[]},{subjectStatus:503},{subjects:[{id:student,displayName:null}]}]){
  const f=fixture(options);const html=await(await staging.fetch(req("/piner/house"),f.env)).text();assert.match(html,/data-private-portfolio-admitted="true"/);assert.doesNotMatch(html,/General students|data-student-id=|static-review/);assert.ok(f.pin.every(x=>x.endsWith("/session")));
 }
 const f=fixture({subjectStatus:401});assert.equal((await staging.fetch(req("/piner/house"),f.env)).status,302);
});
