// Run with node scripts/pap945-classroom-reads.mjs
import { chromium } from "@playwright/test";
import { build } from "esbuild";
import assert from "node:assert/strict";

const bundle = await build({
  bundle:true, write:false, jsx:"automatic",
  stdin:{loader:"tsx",resolveDir:process.cwd(), contents:`
    import {createRoot} from "react-dom/client";
    import Shell from "./app/prototype/tos-vnext-integration/TosVNextIntegrationClient";
    window.reads={context:0,shift:0};
    createRoot(document.querySelector("main")).render(
      <Shell canonicalEntry={{route:{app:window.app,tab:"today"},centerId:window.center}}/>
    );
  `},
  plugins:[{name:"shell-fixture",setup(builder){
    builder.onResolve({filter:/^@\//},args=>({path:args.path,namespace:"fixture"}));
    builder.onLoad({filter:/.*/,namespace:"fixture"},()=>({contents:`
      const scope={centers:[{id:"allowed"}],founderMode:false,userId:"actor",staffMemberId:"staff"};
      module.exports={
        default:{}, TosVNextReception:()=>"reception-ready",TosVNextAppHeader:({onHome})=>{window.goHome=onHome;return null},TosVNextContent:({children})=>children,
        TosVNextCard:()=>null,nextConfirmedAssignment:()=>null,
        shiftRuntimeProps:()=>({}),canPresentUnscheduledReview:()=>false,
        workforceApi:{profile:async()=>({data:{displayLabel:"QA"}})},
        staffContext:async()=>{window.reads.context++;return window.revoked?{...scope,centers:[]}:scope},
        isTosVNextCenterAuthorized:(id,centers)=>centers.some(c=>c.id===id),
        canOpenVNextApp:()=>true,
        shiftReadModel:async()=>{window.reads.shift++;return {assignments:[]}},
        TosVNextFrame:({children})=>children,
        TosVNextClassroom:()=>"classroom-ready",
        TosVNextShift:()=>"shift-ready",
        TosVNextHome:({busy,onOpen,notice})=>{window.openReception=()=>onOpen("reception");return notice||(busy?"loading":"home-ready")}
      };
    `}));
  }}]
});
const browser=await chromium.launch();
try {
  for (const [app,center,expected] of [
    ["classroom","allowed",0],["classroom","denied",0],
    ["shift","allowed",1],["home","allowed",1]
  ]) {
    const page=await browser.newPage({viewport:{width:390,height:844}});
    const errors=[];
    page.on("pageerror",e=>{errors.push(e.message);console.error(e.message)});
    await page.setContent("<main></main>");
    await page.evaluate(args=>Object.assign(window,args)&&true,{app,center});
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    await page.waitForFunction(()=>window.reads.context===1,undefined,{timeout:3000});
    await page.evaluate(()=>new Promise(resolve=>requestAnimationFrame(()=>requestAnimationFrame(()=>resolve(true)))));
    const state=await page.evaluate(()=>({reads:window.reads,text:document.body.innerText}));
    assert.deepEqual(errors,[]);
    assert.equal(state.reads.shift,expected);
    if(center==="allowed") assert.ok(state.text.includes(app+"-ready"));
    else assert.ok(!state.text.includes("classroom-ready"));
    if(app==="home"){
      for(const revoked of [false,true]){
        await page.evaluate(()=>window.openReception());
        await page.getByText("reception-ready").waitFor({timeout:3000});
        await page.evaluate(flag=>{window.revoked=flag;window.goHome()},revoked);
        await page.getByText(revoked?"Cơ sở yêu cầu chưa được cấp quyền.":"home-ready").waitFor({timeout:3000});
        assert.deepEqual(await page.evaluate(()=>window.reads),{context:revoked?3:2,shift:2});
        assert.deepEqual(errors,[]);
      }
    }
    console.log("PASS",app,center,state.reads);
    await page.close();
  }
} finally {await browser.close()}
