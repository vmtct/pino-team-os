import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
test("canonical Home uses server proof only and preserves legacy and Founder browse",()=>{
 const page=readFileSync("app/tos/[[...segments]]/page.tsx","utf8");
 const client=readFileSync("app/prototype/tos-vnext-integration/TosVNextIntegrationClient.tsx","utf8");
 assert.match(page,/entry\.route\.app==="home"&&env\.TOS_TRAINING_RUNTIME_ADMISSION==="enabled"/);
 assert.match(page,/trainingProof=await authorizeStaffTrainingCandidate\(/);
 assert.match(page,/runtimeProof=\{shiftProof\} trainingProof=\{trainingProof\}/);
 assert.match(client,/canonicalEntry&&next==="training"&&!ctx\.founderMode/);
 assert.match(client,/staffTrainingLaunchHref\(trainingProof\?\?null,ctx,centerId\)/);
 assert.match(client,/if\(href\)\{window\.location\.assign\(href\);return\}/);
 assert.match(client,/setApp\(next\);setError\(""\)/);
});
