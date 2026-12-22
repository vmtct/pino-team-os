import { chromium } from "@playwright/test";
import { readFileSync } from "node:fs";
import { stripTypeScriptTypes } from "node:module";
const source = readFileSync(new URL("../lib/tos-photo-recovery.ts", import.meta.url), "utf8");
const browser = await chromium.launch({channel:"chrome"});
try {
 const page = await browser.newPage();
 await page.addScriptTag({content:stripTypeScriptTypes(source).replaceAll("export ","")});
 console.log(await page.evaluate(async () => {
 const canvas=document.createElement('canvas');
 canvas.width=2400;canvas.height=1800;
 const ctx=canvas.getContext('2d'), noise=ctx.createImageData(2400,1800);
 for(let i=0;i<noise.data.length;i+=65536)crypto.getRandomValues(noise.data.subarray(i,i+65536));
 ctx.putImageData(noise,0,0);
 const blob=await new Promise(resolve=>canvas.toBlob(resolve,'image/png'));
 const file=new File([blob],'large.png',{type:'image/png'});
 const results=[file.size];
 for(const flow of ['reception','checklist','attendance']){
 const data=flow==='attendance'?encodeEvidence(canvas,flow):await prepareEvidence(file,flow);
 const img=new Image();img.src=data;await img.decode();
 const size=atob(data.split(',')[1]).length;
 if(size>(flow==='attendance'?358400:512000)||img.width>1600||size<128)throw Error(flow);
 results.push([flow,size,img.width,img.height]);
 }
 for(const [bytes,type] of [['','image/jpeg'],['bad','image/png'],['bad','image/heic'],['bad','text/plain']]){
 let error='';try{await prepareEvidence(new File([bytes],'x',{type}),'checklist')}catch(e){error=e.message}
 if(!error)throw Error('expected rejection');results.push(error)
 }
 return results;
}));
} finally {
 await browser.close();
}
