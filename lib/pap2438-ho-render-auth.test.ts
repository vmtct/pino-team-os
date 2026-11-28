import { execFileSync } from "node:child_process";
import { readFileSync } from "node:fs";
import assert from "node:assert/strict";
import test from "node:test";

test("PAP-2438 uses the same render gate for the HO layout and normal Staff page, not the review path",()=>{
  const layout=readFileSync("app/ho/layout.tsx","utf8");
  const page=readFileSync("app/ho/staff/page.tsx","utf8");
  for(const source of [layout,page]){
    assert.match(source,/import \{ authorizeHoShellForRender \} from "@\/lib\/ho-render-auth\.server";/);
    assert.match(source,/await authorizeHoShellForRender\(\)/);
    assert.match(source,/export const dynamic = "force-dynamic"/);
  }
  const review=page.indexOf("await authorizeStaffStageReview");
  const ordinary=page.indexOf("await authorizeHoShellForRender");
  assert.ok(review>=0&&review<ordinary);
  assert.match(page,/if\(!actor\.entitled\|\|!actor\.userId\|\|!actor\.permissionKeys\.includes\("team\.bo\.access"\)\)forbidden\(\)/);
});

test("PAP-2438 real RSC renderer shares one check per request, including denial, and never across identities",()=>{
  execFileSync(process.execPath,["--conditions=react-server","scripts/pap2438-ho-render-auth.fixture.cjs"],{timeout:15000});
});
