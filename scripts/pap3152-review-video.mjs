import {chromium} from "playwright";
import {readFileSync,existsSync} from "node:fs";
import {createServer} from "node:http";
import {once} from "node:events";
import {resolve} from "node:path";
import assert from "node:assert/strict";
const root=resolve("tmp/pap3152-native-evidence");
const server=createServer((req,res)=>{
 const match=/^\/shift-action-(390|1280)\.webm$/.exec(req.url);
 if(match){res.setHeader("Content-Type","video/webm");res.end(readFileSync(resolve(root,"shift-action-"+match[1]+".webm")));return;}
 res.setHeader("Content-Type","text/html");res.end("<video muted autoplay controls></video>");
});
server.listen(0,"127.0.0.1");await once(server,"listening");
let browser;
try{
 const exe=["C:/Program Files/Google/Chrome/Application/chrome.exe","C:/Program Files (x86)/Google/Chrome/Application/chrome.exe"].find(existsSync);
 browser=await chromium.launch({headless:true,...(exe?{executablePath:exe}:{})});
 for(const w of [390,1280]){
  const page=await browser.newPage();await page.goto("http://127.0.0.1:"+server.address().port);
  await page.evaluate(w=>{document.querySelector("video").src="/shift-action-"+w+".webm"},w);
  await page.waitForFunction(()=>{const v=document.querySelector("video");return v.readyState>=2&&v.currentTime>0.75});
  const state=await page.evaluate(()=>{const v=document.querySelector("video");return {width:v.videoWidth,height:v.videoHeight,time:v.currentTime,error:v.error}});
  assert.equal(state.width,w);assert.equal(state.height,800);assert.equal(state.error,null);console.log("PLAYBACK PASS "+JSON.stringify(state));await page.close();
 }
}finally{await browser?.close();server.close()}
