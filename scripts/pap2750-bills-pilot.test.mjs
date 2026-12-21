import {test} from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
const read=p=>readFileSync(p,"utf8");
test("PAP-2750: ordinary BO/HO Bills render the approved native page, never the staged fixture",()=>{
 const bo=read("app/bo/bills/page.tsx"),ho=read("app/ho/billing/bills/page.tsx");
 assert.match(bo,/if\(host!=="bo\.staging\.pinohouse\.art"\)notFound\(\)/);
 assert.match(bo,/return <BoBillsTdd\/>/);
 assert.match(ho,/return <HoBillsTdd\/>/);
 assert.match(bo,/if\(reviewRequested\(q\)\)/); assert.match(bo,/authorizeBillsReview\(/);
 for(const route of [bo,ho]){
  assert.doesNotMatch(route,/PAP2487_BILLS_PII_M1_FIXTURE|BillPiiStagingEntry|billPiiStageQuery|billPiiStageLocation/);
  assert.doesNotMatch(route,/createBillPiiM1Fixture/);
 }
});
test("PAP-2750: original server-side authorization, native adapters, and Center scope remain present",()=>{
 const bo=read("app/bo/layout.tsx"),ho=read("app/ho/layout.tsx");
 assert.match(bo,/await authorizeBoShell\(requestHeaders, env\)/);
 assert.match(bo,/forbidden\(\)/);
 assert.match(ho,/else await authorizeHoShellForRender\(\)/);
 assert.match(ho,/forbidden\(\)/);
 const nativeBo=read("app/bo/bills/BoBillsTdd.tsx"),nativeHo=read("app/ho/billing/bills/HoBillsTdd.tsx");
 assert.match(nativeBo,/createBoTddAdapter\(\{[^}]+centerId:centerId,centerSource/);
 // PAP-2942 approves BO viewer-only TDD, while original server and Center fences remain.
 const boSchema=read("app/bo/bills/schema.ts"),relations=read("app/bo/bills/BillRelationWorkspace.tsx");
 assert.doesNotMatch(nativeBo+relations,/authorize\("billing\.manage"\)|BillDraftEditor|onCreate=|writes=/);
 assert.match(boSchema,/capabilities:\{read:P\}/);
 assert.match(boSchema,/inlineEdit:\{fields:\[\],enabled:false\}/);
 assert.match(relations,/if\(adapter\.mutation\)throw/);
 assert.match(nativeHo,/createHoTddAdapter\(/);
});
