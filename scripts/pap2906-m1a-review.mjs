/** PAP-2906 isolated native fixture and recording. No listener or live business requests. */
import {build} from "esbuild";
import {chromium} from "playwright";
import {mkdirSync,writeFileSync,readFileSync,existsSync} from "node:fs";
import {resolve,join} from "node:path";
import {createHash} from "node:crypto";
import assert from "node:assert/strict";
const output=resolve(process.argv[2]);if(existsSync(output))throw Error("Preserve existing evidence");mkdirSync(output,{recursive:true});
const logo=readFileSync("D:/tmp/PAP2866-GLOBAL-TAG-BO-logo-white.png");
assert.equal(createHash("sha256").update(logo).digest("hex"),"ed3e525cd6c51fdd4a4a8f9e984c13eec14e0b37245e8c2a8fc9ca8b23cf594b");
const icon=readFileSync(process.argv[3]);
const shims={
 "next/navigation":'export const usePathname=()=>location.pathname;export const useSearchParams=()=>new URLSearchParams(location.search);export const useRouter=()=>({push(){throw Error("Local navigation only")},replace(){throw Error("Local navigation only")},refresh(){location.reload()}});export const redirect=()=>{throw Error("Local navigation only")};',
 "next/link":'export default function Link({href,children,prefetch,...props}){return <a {...props} href={href} onClick={e=>{props.onClick?.(e);e.preventDefault()}}>{children}</a>}',
 "next/image":'export default function Image({src,alt,width,height,className}){return <img className={className} alt={alt} width={width} height={height} src={typeof src==="string"?src:src?.src}/ >}',
 "next/dynamic":'export default function dynamic(){return ()=>null}',
 "local-logout":'export function LogoutButton(){return <button disabled aria-label="Logout unavailable in local fixture">×</button>}'
};
const result=await build({entryPoints:["e2e/fixtures/pap2906-unscheduled-review.tsx"],outfile:"fixture.js",write:false,bundle:true,platform:"browser",format:"iife",jsx:"automatic",metafile:true,define:{"process.env.NODE_ENV":'"production"',"process.env.NEXT_PUBLIC_TOS_ASSET_BASE":'"/qa"'},plugins:[{name:"local-fixture-adapters",setup(b){
 b.onResolve({filter:/^next\/(?:navigation|link|image|dynamic)$/},a=>({path:a.path,namespace:"fixture"}));
 b.onResolve({filter:/^@\/app\/components\/tos-shell\/LogoutButton$/},()=>({path:"local-logout",namespace:"fixture"}));
 b.onLoad({filter:/.*/,namespace:"fixture"},a=>({contents:shims[a.path],loader:"jsx",resolveDir:process.cwd()}));
}}]});
const js=result.outputFiles.find(f=>f.path.endsWith(".js")).text,css=result.outputFiles.find(f=>f.path.endsWith(".css")).text;
for(const file of ["app/components/tos-vnext/TosVNextShift.tsx","app/components/tos-ds/TosDesignSystem.tsx","app/bo/workforce/timekeeping/TimekeepingView.tsx","app/bo/shell/BoApplicationShell.tsx"]){assert.ok(Object.keys(result.metafile.inputs).some(p=>p.replaceAll("\\","/")===file),"Native source missing "+file);}
writeFileSync(join(output,"bundle.js"),js);writeFileSync(join(output,"bundle.css"),css);writeFileSync(join(output,"inputs.json"),JSON.stringify(result.metafile.inputs,null,2));const digest=createHash("sha256").update(js).update(css).update(logo).update(icon).digest("hex");
const browser=await chromium.launch({headless:true,channel:"chrome"}),proofs=[];
try{
 for(const [i,viewport] of [{width:1280,height:800},{width:390,height:844}].entries()){
  const context=await browser.newContext({viewport,recordVideo:{dir:output,size:viewport}});const errors=[],mutations=[];
  try{
   const page=await context.newPage();page.on("pageerror",e=>errors.push(e.message));
   await page.route("**/*",r=>{const req=r.request(),u=new URL(req.url());if(req.method()!=="GET"){mutations.push(req.method()+" "+u.pathname);return r.abort();}
    if(u.pathname.endsWith("/AppIcon/shift.png"))return r.fulfill({contentType:"image/png",body:icon});
    if(/(?:Pino%20Logo%20White|Pino%20Logo%20White\.png|pino-logo-white)\.png$/i.test(u.pathname)||u.pathname.includes("Pino%20Logo%20White.png"))return r.fulfill({contentType:"image/png",body:logo});
    if(u.origin!=="http://127.0.0.1")return r.abort();
    if(u.pathname==="/api/bo/centers")return r.fulfill({json:{data:[{id:"11111111-1111-4111-8111-111111111111",displayName:"Cần Thơ · Mẫu"}]}});
    if(u.pathname.startsWith("/api/"))return r.fulfill({status:403,json:{error:{message:"No business transport in local fixture"}}});
    if(u.pathname==="/tos/shift/today"||u.pathname==="/bo/workforce/timekeeping")return r.fulfill({contentType:"text/html",body:'<!doctype html><html lang="vi" data-bo-ui-authority="v25" data-bo-design-system="v25"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><style>'+css+'</style></head><body style="margin:0"><div id="root"></div><script>'+js+'</script></body></html>'});
    return r.abort();
   });
   const go=path=>page.goto("http://127.0.0.1"+path);
   const button=name=>page.getByRole("button",{name,exact:true});
   const snap=async name=>{await page.waitForTimeout(450);await page.screenshot({path:join(output,i+"-"+name+".png")});};
   await go("/tos/shift/today");await button("Check-in").click({timeout:20000});
   const warning=page.getByRole("dialog",{name:"Check-in ngoài lịch"}),reason=warning.getByRole("textbox"),next=warning.getByRole("button",{name:"Tiếp tục Check-in"});
   await warning.waitFor();assert.ok(await next.isDisabled());await reason.fill("   ");assert.ok(await next.isDisabled());await snap("empty-warning");await warning.getByRole("button",{name:"Hủy"}).click();await warning.waitFor({state:"hidden"});
   assert.ok(await button("Check-in").isEnabled());await button("Check-in").click();assert.equal(await reason.inputValue(),"");await reason.fill("Hỗ trợ lớp ngoài lịch");assert.ok(await next.isEnabled());await snap("reason-warning");await next.click();
   const camera=page.getByRole("dialog",{name:"Chụp bằng chứng Check-in"});await camera.waitFor();
   if(i===0){await camera.getByRole("button",{name:"Chụp ảnh",exact:true}).click();await camera.getByRole("button",{name:"Xác nhận ảnh",exact:true}).click();}
   else{await camera.getByRole("button",{name:"Mô phỏng camera không khả dụng"}).click();await camera.getByRole("button",{name:"Check-in không có ảnh"}).click();}
   await page.getByText("Ngoài lịch · Giờ công chờ Manager đối soát.",{exact:true}).waitFor();await snap("open");await button("Check-out").click();const out=page.getByRole("dialog",{name:"Chụp bằng chứng Check-out"});await out.getByRole("button",{name:"Mô phỏng camera không khả dụng"}).click();await out.getByRole("button",{name:"Check-out không có ảnh"}).click();await out.getByRole("button",{name:"Xác nhận Check-out"}).click();await page.getByText("Đã kết thúc ca mẫu",{exact:true}).waitFor();await snap("closed");
   await button("Giờ công").click();await page.getByText("Ngoài lịch · Chờ đối soát",{exact:false}).waitFor();await snap("history");
   await go("/tos/shift/today?scenario=scheduled");await button("Check-in").click();await camera.waitFor();assert.equal(await warning.count(),0);await camera.getByRole("button",{name:"Chụp ảnh",exact:true}).click();await camera.getByRole("button",{name:"Xác nhận ảnh",exact:true}).click();assert.equal(await page.getByText("Ngoài lịch · Giờ công chờ Manager đối soát.",{exact:true}).count(),0);await button("Check-out").waitFor();await snap("scheduled");
   await go("/tos/shift/today?scenario=cancelled");await button("Check-in").click();await warning.waitFor();await warning.getByRole("button",{name:"Hủy"}).click();
   await go("/tos/shift/today?scenario=error");assert.ok(await button("Check-in").isDisabled());
   await page.setViewportSize({width:1365,height:850});await go("/bo/workforce/timekeeping?scenario=open");
   await page.getByText("Giờ công chờ đối soát",{exact:false}).waitFor({timeout:20000});await snap("bo-open");
   await go("/bo/workforce/timekeeping");await page.getByText("Giờ công chờ đối soát",{exact:false}).waitFor({timeout:20000});await snap("bo-closed");await page.getByRole("row").filter({has:page.getByText("Nhân viên mẫu",{exact:true})}).click();
   await page.getByText("Hỗ trợ lớp ngoài lịch",{exact:true}).waitFor();await page.getByText("Chờ Manager đối soát",{exact:true}).waitFor();assert.equal(await button("Correct attendance").count(),0);await snap("bo-detail");
   assert.equal(errors.length,0,errors.join("; "));assert.equal(mutations.length,0,mutations.join("; "));
   proofs.push({pass:i+1,viewport,artifactDigest:digest,checks:"warning, empty/whitespace, cancel, valid reason, camera, open, closed, history, scheduled, cancelled, read error, BO OPEN/CLOSED/detail, no write",video:await page.video().path(),result:"PASS"});
  }finally{await context.close();}
 }
}finally{await browser.close();writeFileSync(join(output,"results.json"),JSON.stringify(proofs,null,2));}
console.log("M1A_INTERACTION_PASS "+JSON.stringify(proofs));
