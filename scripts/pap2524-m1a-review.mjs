/** Isolated native fixture and scoped Playwright recording; no server listener or live requests. */
import {build} from "esbuild";
import {chromium} from "playwright";
import {mkdirSync,writeFileSync,existsSync} from "node:fs";
import {resolve,join} from "node:path";
import assert from "node:assert/strict";
const output=resolve(process.argv[2]||"../m1a-evidence");if(existsSync(output))throw Error("Preserve existing evidence");mkdirSync(output,{recursive:true});
const mission="44444444-4444-4444-8444-444444444444",student="22222222-2222-4222-8222-222222222222",assignment="55555555-5555-4555-8555-555555555555";
const card={missionId:mission,missionCodeSnapshot:"QA-AC-01",missionNameSnapshot:"Phác họa nhân vật Chibi",status:"ASSIGNED",version:1,contextLabel:null,assignmentId:assignment,catalogLevel:1};
const choice={missionId:mission,code:"QA-AC-01",name:"Phác họa nhân vật Chibi",level:1,available:true,assignmentId:null,lockReasons:[]};
const shims={
 "@\/lib/tos-mission-assignment-tab-read":'export function startMissionAssignmentTabRead(scope,publish){publish('+JSON.stringify({state:"READY",groups:[{studentId:student,studentName:"Học viên mẫu",cards:[card]}]})+');return ()=>{}};export const missionTabReadMessage=()=>"Không tải được";',
 "@\/lib/tos-mission-assignment-command-runtime":'export const getTosMissionCommandChoices=async()=>'+JSON.stringify([choice])+';export const createTosMissionAssignmentVerified=async()=>{throw Error("Local fixture denies writes")};export const replaceTosMissionAssignmentVerified=createTosMissionAssignmentVerified;',
 "@\/lib/tos-mission-completion-read":'export const readTosNewMissionGuard=async()=>"CLEAR";export const readTosMissionCompletion=async()=>{throw Error("Fixture does not support completion")};',
 "next/navigation":'export const usePathname=()=>location.pathname;export const useRouter=()=>({push(){throw Error("Local only")},replace(){throw Error("Local only")}});export const useSearchParams=()=>new URLSearchParams();',
 "next/link":'export default function Link({children}){return children}',
 "next/image":'export default function Image(){return null}',
 "next/dynamic":'export default function dynamic(){return ()=>null}'
};
const bundle=await build({entryPoints:["e2e/fixtures/pap2524-lesson-reader.tsx"],outfile:"fixture.js",write:false,bundle:true,platform:"browser",format:"iife",jsx:"automatic",metafile:true,define:{"process.env.NODE_ENV":'"production"',"process.env.NEXT_PUBLIC_PINO_DIARY_STAGING_WRITE":'"false"',"process.env.NEXT_PUBLIC_TOS_ASSET_BASE":'"/qa"'},plugins:[{name:"local-fixture-adapters",setup(b){b.onResolve({filter:/^(?:@\/lib\/tos-mission-assignment-tab-read|@\/lib\/tos-mission-assignment-command-runtime|@\/lib\/tos-mission-completion-read|next\/(?:navigation|link|image|dynamic))$/},a=>({path:a.path,namespace:"fixture"}));b.onLoad({filter:/.*/,namespace:"fixture"},a=>({contents:shims[a.path],loader:"js",resolveDir:process.cwd()}));}}]});
const js=bundle.outputFiles.find(f=>f.path.endsWith(".js")).text,css=bundle.outputFiles.find(f=>f.path.endsWith(".css")).text;
writeFileSync(join(output,"bundle.js"),js);writeFileSync(join(output,"bundle.css"),css);writeFileSync(join(output,"inputs.json"),JSON.stringify(bundle.metafile.inputs,null,2));
const browser=await chromium.launch({headless:true,channel:"chrome"});const proofs=[];
// Original local QA worksheet, not canon. Raster canvas + isolated two-second media.
const assetPage=await browser.newPage({viewport:{width:720,height:400}});
const assets=await assetPage.evaluate(async()=>{
 const c=document.createElement("canvas");c.width=720;c.height=400;document.body.append(c);const ctx=c.getContext("2d");
 const ink="#395144",soft="#b1c9b7";
 function draw(t=0){ctx.fillStyle="#f8f7f1";ctx.fillRect(0,0,720,400);ctx.fillStyle=ink;ctx.font="bold 24px Segoe UI";ctx.fillText("Chibi · Dựng hình khối",30,44);
 ctx.strokeStyle="#d1dcd1";ctx.lineWidth=1;for(const y of [82,211,340]){ctx.beginPath();ctx.moveTo(20,y);ctx.lineTo(700,y);ctx.stroke()}
 for(let k=0;k<3;k++){const x=124+232*k;ctx.strokeStyle=soft;ctx.lineWidth=2;ctx.setLineDash([7,5]);ctx.beginPath();ctx.moveTo(x,74);ctx.lineTo(x,344);ctx.stroke();ctx.setLineDash([]);ctx.strokeStyle=ink;ctx.lineWidth=3;
 ctx.beginPath();ctx.ellipse(x,151,57,65,0,0,Math.PI*2);ctx.stroke();ctx.beginPath();ctx.ellipse(x,248,33,36,0,0,Math.PI*2);ctx.stroke();
 ctx.beginPath();ctx.moveTo(x-25,229);ctx.lineTo(x-52,278);ctx.moveTo(x+25,229);ctx.lineTo(x+52,278);ctx.moveTo(x-12,282);ctx.lineTo(x-29,330);ctx.moveTo(x+12,282);ctx.lineTo(x+29,330);ctx.stroke();
 if(k>0){ctx.strokeStyle="#7e9a84";ctx.beginPath();ctx.moveTo(x-55,153);ctx.lineTo(x+55,153);ctx.moveTo(x,89);ctx.lineTo(x,216);ctx.stroke()}
 if(k>1){ctx.strokeStyle=ink;ctx.beginPath();ctx.ellipse(x-19,155,5,8,0,0,6.29);ctx.ellipse(x+19,155,5,8,0,0,6.29);ctx.stroke();ctx.beginPath();ctx.arc(x,172,9,.2,Math.PI-.2);ctx.stroke()}
 ctx.fillStyle=ink;ctx.font="600 16px Segoe UI";ctx.textAlign="center";ctx.fillText(["1. Dựng hình","2. Định trục","3. Thêm biểu cảm"][k],x,376);ctx.textAlign="start";}
 if(t>0){ctx.fillStyle="#50a26a";ctx.fillRect(0,395,720*Math.min(1,t/1600),5);}}
 draw();const png=c.toDataURL("image/png").split(",")[1];
 const stream=c.captureStream(15),recorder=new MediaRecorder(stream,{mimeType:"video/webm;codecs=vp8"}),chunks=[];recorder.ondataavailable=e=>chunks.push(e.data);
 const finished=new Promise(resolve=>recorder.onstop=resolve);recorder.start();const start=performance.now();await new Promise(resolve=>{const tick=()=>{const t=performance.now()-start;draw(t);if(t<1800)requestAnimationFrame(tick);else resolve()};requestAnimationFrame(tick)});recorder.stop();await finished;stream.getTracks().forEach(t=>t.stop());
 const video=await new Promise(resolve=>{const r=new FileReader();r.onload=()=>resolve(String(r.result).split(",")[1]);r.readAsDataURL(new Blob(chunks,{type:"video/webm"}))});return {png,video};
});await assetPage.close();
const wav=Buffer.alloc(44+16000*2);wav.write("RIFF",0);wav.writeUInt32LE(wav.length-8,4);wav.write("WAVEfmt ",8);wav.writeUInt32LE(16,16);wav.writeUInt16LE(1,20);wav.writeUInt16LE(1,22);wav.writeUInt32LE(16000,24);wav.writeUInt32LE(32000,28);wav.writeUInt16LE(2,32);wav.writeUInt16LE(16,34);wav.write("data",36);wav.writeUInt32LE(wav.length-44,40);for(let i=0;i<16000;i++)wav.writeInt16LE(Math.round(Math.sin(i*2*Math.PI*440/16000)*300),44+i*2);
const media={"/qa/pap2524/worksheet.png":{contentType:"image/png",body:Buffer.from(assets.png,"base64")},"/qa/pap2524/worksheet.webm":{contentType:"video/webm",body:Buffer.from(assets.video,"base64")},"/qa/pap2524/tone.wav":{contentType:"audio/wav",body:wav}};for(const [p,a] of Object.entries(media))writeFileSync(join(output,p.split("/").at(-1)),a.body);

try{
 for(const viewport of [{width:1280,height:800},{width:390,height:844}]){
 const context=await browser.newContext({viewport,recordVideo:{dir:output,size:viewport}});
 try{
 const page=await context.newPage(),errors=[];page.on("pageerror",e=>errors.push(e.message));
 await page.route("**/*",route=>{const url=route.request().url();const asset=media[new URL(url).pathname];if(asset&&url.startsWith("http://127.0.0.1/qa/pap2524/"))return route.fulfill(asset);return /^http:\/\/127\.0\.0\.1\/tos\/classroom(?:\?scenario=(?:empty|error))?$/.test(url)?route.fulfill({contentType:"text/html",body:'<!doctype html><html lang="vi"><head><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body style="margin:0"><div id="root"></div><script>'+js+'</script></body></html>'}):route.abort()});
 await page.goto("http://127.0.0.1/tos/classroom");await page.getByRole("button",{name:"Giáo Án QA-AC-01"}).click({timeout:20000});
 const dialog=page.getByRole("dialog",{name:"Giáo án"}),island=dialog.locator("[data-compact]"),region=dialog.getByRole("region",{name:"Hướng dẫn"});
 await dialog.getByRole("heading",{name:"Phác họa nhân vật Chibi",exact:true}).waitFor();
 await page.waitForTimeout(500);await page.screenshot({path:join(output,viewport.width+"-guide.png")});
 const full=await island.boundingBox();assert.ok(full.width>=275&&full.height>=42);await region.evaluate(el=>el.scrollBy(0,300));await page.waitForTimeout(380);const small=await island.boundingBox();assert.ok(Math.abs(small.width/full.width-.5)<.03 && Math.abs(small.height/full.height-.5)<.03);
 await page.screenshot({path:join(output,viewport.width+"-compact.png")});await dialog.getByRole("button",{name:"Hướng dẫn",exact:true}).click();await page.waitForTimeout(220);assert.equal(await island.getAttribute("data-compact"),"false");await region.evaluate(el=>el.scrollBy(0,70));await page.waitForTimeout(220);assert.equal(await island.getAttribute("data-compact"),"true");await region.evaluate(el=>el.scrollBy(0,-100));await page.waitForTimeout(380);assert.ok(Math.abs((await island.boundingBox()).width/full.width-1)<.03);
 for(const tab of ["Mục tiêu","Minh họa","Nghiệm thu","Hướng dẫn"]){await dialog.getByRole("button",{name:tab,exact:true}).click();await dialog.getByRole("heading",{name:"Phác họa nhân vật Chibi",exact:true}).waitFor();await page.waitForTimeout(650);await page.screenshot({path:join(output,viewport.width+"-"+tab+".png")});
 if(tab==="Minh họa"){
  const img=dialog.getByRole("img",{name:"Sơ đồ hình khối Chibi"});await img.waitFor();assert.ok(await img.evaluate(el=>el.complete&&el.naturalWidth>0));await dialog.getByRole("button",{name:"Mở ảnh Sơ đồ hình khối Chibi"}).click();await dialog.getByRole("group",{name:"Ảnh phóng to"}).waitFor();await page.waitForTimeout(650);await page.screenshot({path:join(output,viewport.width+"-lightbox.png")});await dialog.getByRole("button",{name:"Đóng ảnh"}).click();
  for(const tag of ["video","audio"]){const player=dialog.locator(tag);await player.evaluate(el=>el.scrollIntoView({block:"center"}));await page.waitForTimeout(220);const pb=await player.boundingBox(),ib=await island.boundingBox();assert.ok(pb.y+pb.height<=ib.y||pb.y>=ib.y+ib.height,"Player controls must be reachable without island overlap");await player.evaluate(async el=>{el.muted=true;await el.play();await new Promise(r=>setTimeout(r,250));if(el.currentTime<=0)throw Error("Media playback not progressing");el.pause()});}
  assert.equal(await dialog.getByRole("link",{name:/Video tham khảo bên ngoài/}).count(),1);assert.equal(await dialog.getByRole("link",{name:/Nguồn ngoài allowlist/}).count(),0);
  // scroll may compact island; tap once to re-expand before changing tabs
  if(await island.getAttribute("data-compact")==="true"){await dialog.getByRole("button",{name:"Minh họa",exact:true}).click();await page.waitForTimeout(220);}
 }}
 await dialog.getByRole("button",{name:"Quay lại",exact:true}).click();await page.getByRole("button",{name:"Giáo Án QA-AC-01"}).waitFor();
 await page.getByRole("button",{name:"Thêm Nhiệm Vụ",exact:true}).click();await page.getByRole("button",{name:/QA-AC-01.*Phác họa/}).click();await page.getByRole("button",{name:"Giáo án",exact:true}).click();await dialog.getByRole("heading",{name:"Phác họa nhân vật Chibi",exact:true}).waitFor();await dialog.getByRole("button",{name:"Quay lại",exact:true}).click();await page.getByRole("dialog",{name:"Thêm Nhiệm Vụ"}).waitFor();assert.equal(errors.length,0,errors.join("; "));
 proofs.push({viewport,full,small,result:"PASS",video:await page.video().path()});
 await page.goto("http://127.0.0.1/tos/classroom?scenario=empty");await page.getByRole("button",{name:"Giáo Án QA-AC-01"}).click();await page.getByText("Nhiệm vụ này chưa có giáo án.",{exact:true}).waitFor();
 await page.goto("http://127.0.0.1/tos/classroom?scenario=error");await page.getByRole("button",{name:"Giáo Án QA-AC-01"}).click();await page.getByText("Chưa tải được giáo án.",{exact:true}).waitFor();await dialog.getByRole("button",{name:"Thử lại",exact:true}).click();await page.getByRole("heading",{name:"Bước 1 — Quan sát tỷ lệ"}).waitFor();
 }finally{await context.close();}
 }
}finally{await browser.close();writeFileSync(join(output,"results.json"),JSON.stringify(proofs,null,2));}
console.log(JSON.stringify(proofs));
