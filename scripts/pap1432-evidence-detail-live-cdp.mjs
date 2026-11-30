/** PAP-1432 real-record Detail parity check. No mutation or M1 substitute. */
import assert from "node:assert/strict";
import {chromium} from "@playwright/test";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
if(process.env.CI||process.env.PAP1912_DETAIL_G4!=="1")throw Error("PAP1432_LIVE_G4_NOT_AUTHORIZED");
const center=process.env.PAP1612_REAL_CENTER_ID??"",id=process.env.PAP1612_REAL_SESSION_ID??"",actor=process.env.PAP1612_MANAGER_USER_ID??"",day=process.env.PAP1432_REAL_WORK_DATE??"",sha=process.env.PAP1912_SERVED_SHA??"",deployment=process.env.PAP1912_DEPLOYMENT_ID??"",port=Number(process.env.PAP1612_QA_PORT);
assert([center,id,actor].every(v=>uuid.test(v))&&/^\d{4}-\d{2}-\d{2}$/.test(day)&&/^[a-f0-9]{40}$/.test(sha)&&deployment&&[9342,9343,9344].includes(port),"Exact authorized fixture and serving receipt required");
const origin="https://bo.staging.pinohouse.art",listPath="/api/bo/workforce/timekeeping/photo-evidence?"+new URLSearchParams({centerId:center,workDate:day,limit:"15",offset:"0"}).toString();
const browser=await chromium.connectOverCDP("http://127.0.0.1:"+port,{timeout:15000});
let page;
try{
 const context=browser.contexts()[0];assert(context&&context.pages().every(p=>["about:blank","chrome://newtab/","chrome://new-tab-page/"].includes(p.url())),"QA lane not blank");
 page=await context.newPage();
 await page.route("**/*",r=>["GET","HEAD"].includes(r.request().method())?r.continue():r.abort());
 let mediaReads=0;page.on("request",r=>{if(new URL(r.url()).pathname.includes("/photo/")&&new URL(r.url()).pathname.endsWith("/media"))mediaReads++;});
 const route=origin+"/bo/workforce/timekeeping?centerId="+center;
 await page.goto(route,{waitUntil:"domcontentloaded",timeout:25000});
 assert.equal(new URL(page.url()).origin,origin);
 const proof=await page.evaluate(async({center,id,actor,day,listPath})=>{
  const read=async p=>{const r=await fetch(p,{cache:"no-store",credentials:"same-origin",redirect:"error"});if(r.status!==200)throw Error("Scoped read denied");return (await r.json()).data;};
  const principal=await read("/api/bo/context?centerId="+center);
  if(principal.userId!==actor||principal.surface!=="BO"||!principal.entitled||!principal.permissionKeys?.includes("staff.timekeeping.view")||!principal.permissionKeys?.includes("staff.timekeeping.photo.view"))throw Error("Manager photo scope denied");
  const result=await read(listPath);
  const hits=result.rows.filter(r=>r.id===id&&r.centerId===center&&r.workDate===day);
  if(hits.length!==1||result.rows.some(r=>r.centerId!==center||r.workDate!==day))throw Error("Exact first-page evidence fixture not proven");
  return {name:hits[0].name,state:hits[0].state};
 },{center,id,actor,day,listPath});
 const open=page.getByRole("button",{name:"Bằng chứng check-in",exact:true});await open.waitFor({state:"visible",timeout:15000});await open.click();
 const table=page.locator('section[aria-label="Bằng chứng check-in"] table');
 const row=table.locator('tbody tr[data-record="'+id+'"]');await row.waitFor({state:"visible",timeout:15000});assert.equal(await row.count(),1);
 assert((await row.innerText()).includes(proof.name));await row.press("Enter");
 const full=page.locator("#full-detail");await full.waitFor({state:"visible"});await full.click();
 const detail=page.locator('[data-tdd-shell="detail"]');await detail.waitFor({state:"visible"});assert.equal(await detail.getByRole("heading",{name:proof.name,exact:true}).count(),1);assert.equal(await detail.locator("#detail-subtitle").innerText(),day);
 const labels=["Thông tin","Ảnh bằng chứng","Lịch sử"];assert.deepEqual(await detail.getByRole("tab").allTextContents(),labels);
 for(const name of labels){const tab=detail.getByRole("tab",{name,exact:true});await tab.click();assert.equal(await tab.getAttribute("aria-selected"),"true");await detail.getByRole("tabpanel").waitFor({state:"visible"});}
 assert.equal(mediaReads,0,"Passive tab viewing must not request private media");
 await detail.getByRole("button",{name:"Quay lại bảng",exact:true}).click();await row.waitFor({state:"visible"});
 await page.reload({waitUntil:"domcontentloaded"});await open.waitFor({state:"visible",timeout:15000});
 console.log(JSON.stringify({sha,deployment,detailReadback:"PASS",businessG4:"NOT_RUN",passiveMediaReads:mediaReads}));
}finally{if(page)await page.close().catch(()=>{});await browser.close();}
