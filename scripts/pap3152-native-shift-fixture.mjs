import assert from "node:assert/strict";
import {build} from "esbuild";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {existsSync,readFileSync,mkdirSync} from "node:fs";
import {once} from "node:events";
import {resolve,extname,sep} from "node:path";
const output=resolve("tmp/pap3152-native-evidence");mkdirSync(output,{recursive:true});
const bundle=await build({stdin:{contents:`
 import React from "react";
 import {createRoot} from "react-dom/client";
 import {TosVNextFrame,TosVNextAppHeader} from "./app/components/tos-ds";
 import {TosVNextShift} from "./app/components/tos-vnext/TosVNextShift";
 const data={assignments:[],current:null,history:[],income:null,dailyIncome:null,warnings:{}};
 createRoot(document.getElementById("root")).render(
 <TosVNextFrame app="shift"><TosVNextAppHeader app="shift" station="QA mẫu" onHome={()=>{}}/>
 <TosVNextShift data={data} localDate="2026-12-28" centerId="qa-synthetic" centerName="QA mẫu" profileLabel="Nhân viên mẫu"/>
 </TosVNextFrame>);
 `,resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,outdir:"tmp/pap3152-native",loader:{".module.css":"local-css",".woff2":"dataurl",".woff":"dataurl",".png":"dataurl",".svg":"dataurl"},jsx:"automatic",define:{"process.env.NODE_ENV":'"production"',"process.env":"{}","process.browser":"true"},logLevel:"silent"});
const js=bundle.outputFiles.find(x=>x.path.endsWith(".js")).text;
const css=bundle.outputFiles.find(x=>x.path.endsWith(".css"))?.text??"";
const publicRoot=resolve("public");
const server=createServer((req,res)=>{
 const path=new URL(req.url,"http://127.0.0.1").pathname;
 if(path==="/bundle.js"){res.setHeader("Content-Type","application/javascript");res.end(js);return}
 if(path==="/bundle.css"){res.setHeader("Content-Type","text/css");res.end(css);return}
 if(path==="/tos/shift/today"){res.setHeader("Content-Type","text/html; charset=utf-8");res.end('<html lang="vi"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/bundle.css"><div id="root"></div><script src="/bundle.js"></script></html>');return}
 const asset=resolve(publicRoot,"."+path);
 const mime={".png":"image/png",".svg":"image/svg+xml",".jpg":"image/jpeg",".webp":"image/webp",".ico":"image/x-icon"}[extname(asset)];
 if(asset.startsWith(publicRoot+sep)&&mime&&existsSync(asset)){res.setHeader("Content-Type",mime);res.end(readFileSync(asset));return;}
 res.statusCode=404;res.end();
});
server.listen(0,"127.0.0.1");await once(server,"listening");let browser;
try{
 const exe=["C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find(existsSync);
 browser=await chromium.launch({headless:true,...(exe?{executablePath:exe}:{})});
 for(const width of [390,1280]){
  const page=await browser.newPage({viewport:{width,height:800},recordVideo:{dir:output,size:{width,height:800}}});
  const errors=[];page.on("pageerror",e=>errors.push(e.stack||e.message));
  const unexpected=[];await page.route("**/api/**",route=>{unexpected.push(route.request().url());return route.abort()});
  await page.goto("http://127.0.0.1:"+server.address().port+"/tos/shift/today");
  const blocked=page.getByRole("button",{name:"Check-in",exact:true});
  try{await blocked.waitFor({timeout:8000})}catch(e){console.error(JSON.stringify({errors,body:await page.locator("body").innerText()}));throw e};assert.equal(await blocked.getAttribute("disabled"),null);assert.equal(await blocked.getAttribute("aria-disabled"),"true");
  await page.screenshot({path:resolve(output,"shift-before-"+width+".png")});await page.waitForTimeout(1200);
  const box=await blocked.boundingBox();await page.mouse.click(box.x+box.width/2,box.y+box.height/2);
  await page.getByRole("status").filter({hasText:"Bạn chưa được phân công ca hợp lệ"}).waitFor();
  await page.screenshot({path:resolve(output,"shift-blocked-"+width+".png")});
  assert.equal(await page.getByRole("dialog").count(),0);
  assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
  assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);await page.waitForTimeout(2400);
  console.log("PASS native shift fixture "+width+"px: visible blocked reason, no camera or overflow");
  const video=page.video();await page.close();if(video)await video.saveAs(resolve(output,"shift-action-"+width+".webm"));
 }
 console.log(output);
}finally{await browser?.close();server.close();}
