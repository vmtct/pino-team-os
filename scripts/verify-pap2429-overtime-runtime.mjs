import assert from "node:assert/strict";
import {build} from "esbuild";
import {chromium} from "playwright";
import {createServer} from "node:http";
import {existsSync,readFileSync,mkdirSync} from "node:fs";
import {once} from "node:events";
import {resolve,extname,sep} from "node:path";
const output=resolve("tmp/pap2429-overtime-runtime");mkdirSync(output,{recursive:true});
const bundle=await build({stdin:{contents:`
 import React from "react";
 import {createRoot} from "react-dom/client";
 import {TosVNextFrame,TosVNextAppHeader} from "./app/components/tos-ds";
 import {TosVNextShift} from "./app/components/tos-vnext/TosVNextShift";
 const day="2026-12-30",at=t=>day+"T"+t+":00.000Z";
 const row={id:"s1",centerId:"c1",assignmentId:"a1",workDate:day,status:"CLOSED",checkInAt:at("10:10"),checkOutAt:at("14:25"),effective:{checkInAt:at("10:10"),checkOutAt:at("14:25"),durationSeconds:15300},corrected:false,assignmentSummary:{displayLabel:"Ca chiều",startLocalTime:"17:30",endLocalTime:"21:00",coverageMode:"FULL_SHIFT",roleLabels:["Nhân viên"]},payroll:{status:"READY",payableStartAt:at("10:30"),payableEndAt:at("14:00"),payableMinutes:210,adjustmentNote:null}};
 const second={...row,id:"s2",workDate:"2026-12-29",checkInAt:"2026-12-29T10:30:00.000Z",checkOutAt:"2026-12-29T14:00:00.000Z",effective:{checkInAt:"2026-12-29T10:30:00.000Z",checkOutAt:"2026-12-29T14:00:00.000Z",durationSeconds:12600}};
 const data={assignments:[],current:null,history:[row,second],income:null,dailyIncome:null,warnings:{}};
 createRoot(document.getElementById("root")).render(<TosVNextFrame app="shift"><TosVNextAppHeader app="shift" station="QA mẫu" onHome={()=>{}}/><TosVNextShift data={data} localDate="2026-12-31" centerId="c1" centerName="QA mẫu" profileLabel="Nhân viên mẫu" initialTab="hours"/></TosVNextFrame>);
 `,resolveDir:process.cwd(),loader:"tsx"},bundle:true,write:false,outdir:"tmp/pap2429-native",loader:{".module.css":"local-css",".woff2":"dataurl",".woff":"dataurl",".png":"dataurl",".svg":"dataurl"},jsx:"automatic",define:{"process.env.NODE_ENV":'"production"',"process.env":"{}","process.browser":"true"},logLevel:"silent"});
const js=bundle.outputFiles.find(x=>x.path.endsWith(".js")).text,css=bundle.outputFiles.find(x=>x.path.endsWith(".css"))?.text??"";
const publicRoot=resolve("public");
const server=createServer((req,res)=>{
 const path=new URL(req.url,"http://127.0.0.1").pathname;
 if(path==="/bundle.js"){res.setHeader("Content-Type","text/javascript");return res.end(js)}
 if(path==="/bundle.css"){res.setHeader("Content-Type","text/css");return res.end(css)}
 if(path==="/tos/shift/today"){res.setHeader("Content-Type","text/html; charset=utf-8");return res.end('<html lang="vi"><meta name="viewport" content="width=device-width,initial-scale=1"><link rel="stylesheet" href="/bundle.css"><div id="root"></div><script src="/bundle.js"></script></html>')}
 const asset=resolve(publicRoot,"."+path),mime={".png":"image/png",".svg":"image/svg+xml",".jpg":"image/jpeg",".webp":"image/webp",".ico":"image/x-icon"}[extname(asset)];
 if(asset.startsWith(publicRoot+sep)&&mime&&existsSync(asset)){res.setHeader("Content-Type",mime);return res.end(readFileSync(asset))}
 res.statusCode=404;res.end()
});
server.listen(0,"127.0.0.1");await once(server,"listening");let browser;
try{
 browser=await chromium.launch({headless:true,executablePath:"C:/Program Files/Google/Chrome/Application/chrome.exe"});
 for(const width of [390,1280]){
 const page=await browser.newPage({viewport:{width,height:800}});page.setDefaultTimeout(8000);
 const errors=[],unexpected=[],requests=[],postKeys=[];let firstPost=true;
 page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/api/**",async route=>{
  const req=route.request(),url=new URL(req.url());
  if(url.pathname!=="/api/tos-learning/workforce/payroll/extra-time"){unexpected.push(url.pathname);return route.abort()}
  if(req.method()==="GET"){assert.equal(url.searchParams.get("centerId"),"c1");return route.fulfill({json:{data:{data:requests,total:requests.length,nextOffset:null}}})}
  if(req.method()==="POST"){const payload=req.postDataJSON();postKeys.push(req.headers()["idempotency-key"]);
   assert.equal(payload.centerId,"c1");assert.equal(payload.assignmentId,"a1");assert.equal(payload.workDate,"2026-12-30");assert.equal("staffMemberId" in payload,false);
   if(firstPost){firstPost=false;return route.fulfill({status:503,json:{error:{code:"MOCK_RETRY",message:"Lỗi thử lại"}}})}
   const row={...payload,id:"r"+(requests.length+1),staffMemberId:"staff-fixture",status:"PENDING",createdAt:"2026-12-31T00:00:00Z",createdByUserId:"fixture"};
   requests.push(row);return route.fulfill({json:{data:row}})
  }unexpected.push(req.method());return route.abort();
 });
 const shot=n=>page.screenshot({path:resolve(output,n+"-"+width+".png")});
 await page.goto("http://127.0.0.1:"+server.address().port+"/tos/shift/today");
 const buttons=page.getByRole("button",{name:"Yêu cầu tính thêm giờ",exact:true});await buttons.first().waitFor();assert.equal(await buttons.count(),2);
 await shot("01-card");await buttons.first().click();
 const sheet=page.getByRole("dialog");await sheet.waitFor();assert.match(await sheet.innerText(),/17:10 – 17:30/);assert.match(await sheet.innerText(),/21:00 – 21:25/);
 await sheet.getByText("Đang tải lịch sử…",{exact:true}).waitFor({state:"detached"});await shot("02-form");await page.getByLabel("Đến giờ").fill("18:00");await page.getByRole("button",{name:"Gửi yêu cầu"}).click();await sheet.getByText(/Khoảng yêu cầu phải nằm hoàn toàn/).waitFor();assert.equal(postKeys.length,0);
 await page.getByLabel("Đến giờ").fill("17:30");await page.getByLabel("Lý do").fill("Chuẩn bị lớp học mới");await page.getByRole("button",{name:"Gửi yêu cầu"}).click();await sheet.getByText("Lỗi thử lại",{exact:true}).waitFor();await page.getByRole("button",{name:"Gửi yêu cầu"}).click();await sheet.getByText("17:10 – 17:30 · Chờ duyệt",{exact:true}).waitFor();assert.equal(postKeys[0],postKeys[1]);
 await shot("03-pending");
 await page.getByRole("button",{name:"Sau ca · 21:00 – 21:25"}).click();await page.getByLabel("Lý do").fill("Dọn lớp sau giờ học");await page.getByRole("button",{name:"Gửi yêu cầu"}).click();await sheet.getByText("21:00 – 21:25 · Chờ duyệt",{exact:true}).waitFor();
 await page.getByLabel("Lý do").fill("Dọn lớp sau giờ học");await page.getByRole("button",{name:"Gửi yêu cầu"}).click();await sheet.getByText(/trùng với yêu cầu/).waitFor();assert.equal(postKeys.length,3);
 const close=sheet.getByRole("button",{name:/đóng/i});await close.first().click();assert.match(await page.locator("body").innerText(),/17:10 – 17:30 · Chờ duyệt/);
 await buttons.nth(1).click();assert.match(await page.getByRole("dialog").innerText(),/Không có thời gian ngoài phân công/);
 await shot("04-no-extra");await page.getByRole("dialog").getByRole("button",{name:/đóng/i}).first().click();
 assert.equal(await page.evaluate(()=>document.documentElement.scrollWidth<=innerWidth),true);
 assert.deepEqual(errors,[]);assert.deepEqual(unexpected,[]);console.log("PASS "+width+"px native card/sheet, bounds, mocked POST/GET, idempotent retry, two requests, no overtime");
 await page.close();
 }
 console.log(output);
}finally{await browser?.close();server.close()}