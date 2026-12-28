import assert from "node:assert/strict";
import {build} from "esbuild";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {existsSync} from "node:fs";
import {once} from "node:events";
const bundle=await build({stdin:{contents:`
 import React from "react";
 import {createRoot} from "react-dom/client";
 import {TosActionFeedbackProvider} from "./app/components/tos-ds/TosActionFeedback";
 import {AppButton} from "./app/components/tos-ds/Primitives";
 import "./app/components/tos-ds/tokens.css";
 window.audit=[];
 window.commands=0;
 createRoot(document.getElementById("root")).render(<div data-tos-system data-tone="shift"><TosActionFeedbackProvider onIntent={row=>window.audit.push(row)}>
 <AppButton actionCode="STAFF_CHECK_IN" gate={{code:"NO_ACTIVE_ASSIGNMENT",message:"Bạn chưa được phân công ca hợp lệ."}} onClick={()=>window.commands++}>Check-in</AppButton>
 <AppButton actionCode="LEARNER_CHECK_IN" onClick={()=>window.commands++}>Xác nhận đã đến</AppButton>
 </TosActionFeedbackProvider></div>);
 `,resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,outdir:"tmp/pap3152",loader:{".module.css":"local-css"},jsx:"automatic",logLevel:"silent"});
const js=bundle.outputFiles.find(x=>x.path.endsWith(".js")).text;
const css=bundle.outputFiles.find(x=>x.path.endsWith(".css"))?.text??"";
const server=createServer((req,res)=>{
 if(req.url==="/bundle.js"){res.setHeader("Content-Type","application/javascript");res.end(js);return}
 if(req.url==="/bundle.css"){res.setHeader("Content-Type","text/css");res.end(css);return}
 res.setHeader("Content-Type","text/html; charset=utf-8");res.end('<html lang="vi"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/bundle.css"><div id="root"></div><script src="/bundle.js"></script></html>');
});
server.listen(0,"127.0.0.1");await once(server,"listening");let browser;
try{
 const exe=["C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find(existsSync);
 browser=await chromium.launch({headless:true,...(exe?{executablePath:exe}:{})});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:800}});
  await page.goto("http://127.0.0.1:"+server.address().port);
  const blocked=page.getByRole("button",{name:"Check-in"});
  await blocked.waitFor();assert.equal(await blocked.getAttribute("disabled"),null);assert.equal(await blocked.getAttribute("aria-disabled"),"true");
  const box=await blocked.boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
  await page.getByRole("status").filter({hasText:"Bạn chưa được phân công"}).waitFor();
  assert.equal(await page.evaluate(()=>window.commands),0);
  assert.equal(await page.evaluate(()=>window.audit[0].outcome),"BLOCKED");
  await blocked.focus();await page.keyboard.press("Enter");
  assert.equal(await page.evaluate(()=>window.audit.length),2);
  assert.equal(await page.evaluate(()=>window.commands),0);
  await page.getByRole("button",{name:"Xác nhận đã đến"}).click();
  assert.equal(await page.evaluate(()=>window.commands),1);
  assert.equal(await page.evaluate(()=>window.audit[2].outcome),"PENDING");
  assert.equal(await page.evaluate(()=>new Set(window.audit.map(x=>x.id)).size),3);
  console.log("PASS "+width+"px mouse/keyboard, blocked no domain write, permitted exactly one, distinct intent IDs");
  await page.close();
 }
}finally{await browser?.close();server.close();}
