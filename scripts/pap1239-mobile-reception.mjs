// PAP-1239 — run from repository root with node scripts/pap1239-mobile-reception.mjs
import assert from "node:assert/strict";
import { build } from "esbuild";
import { chromium } from "@playwright/test";

const bundle = await build({
  bundle: true, write: false, jsx: "automatic",
  stdin: {
    loader: "tsx", resolveDir: process.cwd(),
    contents: `
      import { createRoot } from "react-dom/client";
      import { ReceptionHouseCheckIn } from "./app/components/tos-vnext/ReceptionHouseCheckIn";
      window.calls = [];
      window.posts = [];
      const api = {
        search: async (_, term) => {
          window.calls.push(term);
          return [{studentProfileId:"student", displayName:"Test", openVisit:null}];
        },
        checkIn: async (input, key) => {
          window.posts.push(key);
          return {visit:{id:"visit",checkedInAt:input.checkedInAt,version:1}};
        }
      };
      createRoot(document.querySelector("main")).render(
        <ReceptionHouseCheckIn centerId="qa" houseApi={api} newCommandKey={()=>"key"}/>
      );
    `
  },
  plugins: [{
    name: "isolated-reception",
    setup(builder) {
      builder.onResolve({filter: /^(\.\.\/tos-ds|@\/lib\/|\.\/TosWishRuntime|\.\/reception-house\.module\.css)/},
        args => ({path: args.path, namespace: "fixture"}));
      builder.onLoad({filter: /.*/, namespace: "fixture"}, () => ({contents: `
        export default {};
        export const TosVNextButton="button", TosVNextCard="section", TosVNextStatus="span";
        export const TosWishRuntime=()=>null, validGuestActor=()=>false;
        export class ReceptionHouseError extends Error {}
        export const tosReceptionHouseApi={};
        export function unexpected(){throw Error("Unexpected guest flow")}
        export {unexpected as guestHouseIntent, unexpected as parseGuestAttempt,
          unexpected as reserveGuestAttempt, unexpected as readGuestAttemptForRecovery};
      `}));
    }
  }]
});
const browser = await chromium.launch();
try {
  for (const width of [375,390,430]) {
    const page = await browser.newPage({viewport:{width,height:800}, isMobile:true, hasTouch:true});
    page.setDefaultTimeout(4000);
    const errors = [];
    page.on("pageerror", error => errors.push(error.message));
    await page.setContent('<meta name="viewport" content="width=device-width"><main></main><button id="outside">Outside</button>');
    await page.addScriptTag({content:bundle.outputFiles[0].text});
    const input = page.locator("input");
    const row = page.locator("#reception-learner-options button");
    await input.fill("Te");
    await row.waitFor();
    // Simulate keyboard dismissal before the tap produces a click.
    await page.evaluate(() => document.addEventListener("pointerdown",
      () => document.querySelector("input").blur(), {once:true,capture:true}));
    await row.tap();
    await page.getByRole("button",{name:"X\u00e1c nh\u1eadn \u0111\u00e3 \u0111\u1ebfn"}).tap();
    await page.waitForFunction(() => window.calls.length === 2);
    for (const term of ["Ab","Abc","Abcd"]) await input.fill(term);
    await row.waitFor();
    await page.locator("#outside").tap();
    await row.waitFor({state:"hidden"});
    assert.deepEqual(await page.evaluate(()=>window.posts), ["key"]);
    assert.deepEqual(await page.evaluate(()=>window.calls), ["Te","Te","Abcd"]);
    assert.deepEqual(errors, []);
    console.log("PASS", width);
    await page.close();
  }
} finally { await browser.close(); }
