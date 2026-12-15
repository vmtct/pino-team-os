/** PAP-2816 / PAP-2813: exact, persisted QA Person Account Detail read-only proof.
 * Operator must independently verify current deployment, selected QA Center,
 * exact actor, fixture provenance, and exclusive native QA lease before opt-in.
 * Never treats a transient M1B preview as persisted lifecycle acceptance. */
import assert from "node:assert/strict";
import { readFileSync } from "node:fs";
import { chromium } from "@playwright/test";
const env=process.env;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const center="01a2724a-8c36-7c8f-ad95-d9e3521fff6d";
const actor=env.PAP2816_QA_MANAGER_ID??"",person=env.PAP2816_QA_PERSON_ID??"";
const port=Number(env.PAP2816_QA_PORT),sha=env.PAP1912_SERVED_SHA??"",deployment=env.PAP1912_DEPLOYMENT_ID??"";
assert(!env.CI&&env.PAP1912_DETAIL_G4==="1","PAP2816_LIVE_G4_NOT_AUTHORIZED");
assert(env.PAP2816_QA_CENTER_ID===center&&uuid.test(actor)&&uuid.test(person)&&[9342,9343,9344].includes(port)&&/^[0-9a-f]{40}$/.test(sha)&&deployment,"PAP2816_EXACT_QA_SCOPE_AND_SERVING_PROOF_REQUIRED");
const manifest=JSON.parse(readFileSync(new URL("../config/pap1912-detail-parity.json",import.meta.url),"utf8"));
const contract=manifest.consumers.find(x=>x.jira==="PAP-2816"&&x.g4?.module==="personAccounts");
assert(contract,"PAP2816_DETAIL_CONTRACT_MISSING");
const origin="https://bo.staging.pinohouse.art";
const browser=await chromium.connectOverCDP("http://127.0.0.1:"+port,{timeout:15000});
let page,blocked=0,errors=0;
try{
 const ctx=browser.contexts()[0];assert(ctx,"PAP2816_QA_CONTEXT_MISSING");
 page=await ctx.newPage();
 await page.route("**/*",async r=>{
  const req=r.request(),url=new URL(req.url());
  if(!["GET","HEAD","OPTIONS"].includes(req.method())){if(!url.pathname.startsWith("/cdn-cgi/"))blocked++;return r.abort();}
  if(url.origin===origin&&url.pathname.startsWith("/api/bo/")&&url.searchParams.has("centerId")&&url.searchParams.get("centerId")!==center){blocked++;return r.abort();}
  return r.continue();
 });
 page.on("pageerror",()=>errors++);
 await page.goto(origin+contract.g4.route,{waitUntil:"domcontentloaded"});
 assert.equal(new URL(page.url()).origin,origin);
 // QA-specific native workspace, never the legacy pilot module.
 await page.locator('#list-screen[data-pap-task="PAP-2816"]').waitFor({state:"visible"});
 const receipt=await page.evaluate(async({actor,person,center})=>{
   async function get(path){const r=await fetch(path,{cache:"no-store",credentials:"same-origin",redirect:"error"});if(r.status!==200)throw Error("PAP2816_SCOPED_READ_DENIED");return (await r.json()).data;}
   const principal=await get("/api/bo/context");
   if(principal.userId!==actor||principal.surface!=="BO"||principal.entitled!==true||!principal.permissionKeys?.includes("identity.person_account.view"))return false;
   const d=await get("/api/bo/identity/person-accounts/"+encodeURIComponent(person)+"?centerId="+encodeURIComponent(center));
   return d.scopeCenterId===center&&d.personId===person&&d.account?.status==="ACTIVE"&&d.account?.createdCenterId===center&&typeof d.fullName==="string"&&/^QA[ _-]/i.test(d.fullName);
 },{actor,person,center});
 assert.equal(receipt,true,"PAP2816_PERSISTED_QA_ACCOUNT_NOT_VERIFIED");
 const row=page.locator(contract.g4.tableSelector+'[data-record="'+person+'"]');
 async function open(){
  await row.waitFor({state:"visible"});assert.equal(await row.count(),1,"PAP2816_EXACT_ROW_REQUIRED");
  await row.click();await page.getByRole("button",{name:"Full Detail",exact:true}).click();
  const detail=page.locator(contract.g4.detailSelector);
  await detail.waitFor({state:"visible"});
  assert.equal(await detail.getByText(/ch\u01b0a l\u01b0u v\u00e0o h\u1ec7 th\u1ed1ng/i).count(),0);
  return detail;
 }
 let detail=await open();
 for(const width of [390,768,1440]){
  await page.setViewportSize({width,height:900});
  assert.deepEqual(await detail.getByRole("tab").allTextContents(),contract.tabs.map(t=>t[1]));
  for(const [,label] of contract.tabs){
   const tab=detail.getByRole("tab",{name:label,exact:true});await tab.click();
   const panel=detail.getByRole("tabpanel");assert(await panel.isVisible());
   assert.equal(await tab.getAttribute("aria-selected"),"true");
   assert.equal(await tab.getAttribute("aria-controls"),await panel.getAttribute("id"));
   assert.equal(await panel.getAttribute("aria-labelledby"),await tab.getAttribute("id"));
  }
  assert(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth+1),"PAP2816_DETAIL_OVERFLOW");
 }
 await detail.locator("#back-to-list").click();await row.waitFor({state:"visible"});
 await page.reload({waitUntil:"domcontentloaded"});detail=await open();
 assert(await detail.getByRole("tabpanel").isVisible());
 assert.equal(blocked,0,"PAP2816_UNEXPECTED_BLOCKED_REQUEST");
 assert.equal(errors,0,"PAP2816_RUNTIME_ERROR");
 console.log(JSON.stringify({detailReadback:"PASS",businessLifecycleG4:"NOT_RUN",sha,deployment,unexpectedWrites:0}));
}finally{await page?.close();await browser.close();}
