import test from "node:test";
import assert from "node:assert/strict";
import { createServer } from "node:http";
import { build } from "esbuild";
import { chromium } from "@playwright/test";
import { readFile } from "node:fs/promises";

test("PAP-2802 native Student Create waits for current directory, never opens and resets during load", {timeout:45000}, async () => {
  const bundle=(await build({entryPoints:["scripts/fixtures/bo-react-entry.tsx"],bundle:true,format:"iife",platform:"browser",target:"es2022",jsx:"automatic",write:false,outdir:"pap2802-memory",banner:{js:"globalThis.process ??= {env:{NODE_ENV: 'production'},browser:true,nextTick:queueMicrotask};"},define:{"process.env.NODE_ENV":'"production"'}})).outputFiles.find(f=>f.path.endsWith(".js")).contents;
  const css=await readFile("public/bo-authority-source/bo-scoped.css");
  const server=createServer((req,res)=>{
    if(req.url==="/runtime.js"){res.writeHead(200,{"content-type":"text/javascript"});res.end(bundle);}
    else if(req.url==="/styles.css"){res.writeHead(200,{"content-type":"text/css"});res.end(css);}
    else if(req.url?.startsWith("/bo?")){res.writeHead(200,{"content-type":"text/html"});res.end('<!doctype html><html lang="vi" data-bo-ui-authority="v25"><head><link rel="stylesheet" href="/styles.css"></head><body><div id="root"></div><script src="/runtime.js"></script></body></html>');}
    else{res.writeHead(404);res.end();}
  });
  await new Promise(resolve=>server.listen(0,"127.0.0.1",resolve));
  const origin="http://127.0.0.1:"+server.address().port;
  let browser;
  const results=[];
  try{
    browser=await chromium.launch({headless:true,channel:process.env.PAP2802_BROWSER||"chrome"});
    for(const mode of ["empty","nonempty","error"]){
      const ctx=await browser.newContext({viewport:{width:1280,height:850}});
      const p=await ctx.newPage();const errors=[],requests=[];p.on("pageerror",e=>errors.push(e.message.slice(0,250)));p.on("request",r=>{const u=new URL(r.url());if(u.origin===origin)requests.push(u.pathname)});p.setDefaultTimeout(5000);
      let release,seen;const gate=new Promise(resolve=>release=resolve),requested=new Promise(resolve=>seen=resolve);
      try{
        await p.route("**/*",async route=>{
          const u=new URL(route.request().url());
          if(u.origin!==origin)return route.abort();
          if(u.pathname==="/api/bo/learners"){
            seen();await gate;
            const rows=mode==="nonempty"?[{id:"01a2724a-8c36-7c8f-ad95-d9e3521fff6d",displayName:"Synthetic Student",activePaths:[],birthYear:2016,status:"ACTIVE",houseMember:false}]:[];
            return route.fulfill({status:mode==="error"?500:200,json:mode==="error"?{error:{message:"Synthetic directory error"}}:{data:rows}});
          }
          if(u.pathname.startsWith("/api/"))return route.fulfill({status:403,json:{error:{code:"TEST_NO_WRITE"}}});
          return route.continue();
        });
        await p.goto(origin+"/bo?module=students&centerId=01a2724a-8c36-7c8f-ad95-d9e3521fff6d",{waitUntil:"domcontentloaded"});
        await Promise.race([requested,new Promise((_,reject)=>setTimeout(()=>reject(Error("No directory request; page errors="+JSON.stringify(errors)+" requests="+JSON.stringify(requests))),6000))]);
        const btn=p.locator("#add-record");await btn.waitFor({state:"visible"});
        const initialDisabled=await btn.isDisabled();
        let prematureDrawer=false;
        if(!initialDisabled){await btn.click({timeout:5000});prematureDrawer=await p.locator("#drawer").isVisible();}
        release();
        const body=p.locator("#table-body");
        if(mode==="error"){await body.locator(".empty-table").waitFor({state:"visible"});await p.waitForTimeout(300);}
        else if(mode==="empty"){await body.locator(".empty-table strong").waitFor({state:"visible"});await p.waitForTimeout(100);}
        else{await body.getByText("Synthetic Student",{exact:true}).waitFor({state:"visible"});}
        const resetObserved=prematureDrawer&&!(await p.locator("#drawer").isVisible());
        const terminalDisabled=await btn.isDisabled();
        let readyDrawer=false;
        if(mode!=="error"&&!terminalDisabled){
          await btn.click({timeout:5000});await p.locator("#drawer").waitFor({state:"visible"});await p.waitForTimeout(200);readyDrawer=await p.locator("#drawer").isVisible();
        }
        results.push({mode,initialDisabled,prematureDrawer,resetObserved,terminalDisabled,readyDrawer});
      }finally{release();await ctx.close();}
    }
  }finally{if(browser)await browser.close();server.closeAllConnections();await new Promise(resolve=>server.close(resolve));}
  console.log("PAP2802_EVIDENCE "+JSON.stringify(results));
  assert.equal(results.length,3);
  for(const r of results){assert.equal(r.initialDisabled,true,r.mode+" must fail closed during load");assert.equal(r.prematureDrawer,false,r.mode+" no premature drawer");assert.equal(r.terminalDisabled,r.mode==="error",r.mode+" correct terminal admission");assert.equal(r.readyDrawer,r.mode!=="error",r.mode+" stable ready drawer");}
});