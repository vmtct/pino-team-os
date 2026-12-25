import test from "node:test";
import assert from "node:assert/strict";
import {mkdtempSync,mkdirSync,writeFileSync,rmSync,readdirSync} from "node:fs";
import {tmpdir} from "node:os";
import {join} from "node:path";
const modulePath = "./archive-staging.mjs";

test("archive exact fresh Team release only", async t=>{
  const {archive} = await import(modulePath);
  const dir=mkdtempSync(join(tmpdir(),"web-"));
  t.after(()=>rmSync(dir,{recursive:true,force:true}));
  const [out,assets,dest]=["out","assets","dest"].map(n=>join(dir,n));
  mkdirSync(out);
  mkdirSync(assets);
  writeFileSync(join(out,"worker.js"),"module");
  writeFileSync(join(assets,"app.js"),"asset");
  writeFileSync(join(assets,"app.js.map"),"private");
  const r={kind:"TEAM_GUARDED_STAGING_CD",productionMutation:false,coreVersion:"01234567-1234-1234-1234-123456789abc",
    result:"SERVING_BOUNDARY_PASS",sourceSha:"a".repeat(40),runId:"12",
    activeVersionId:"01234567-1234-1234-1234-123456789abc"};
  const run=change=>archive(out,assets,dest,{...r,...change},{SHA:r.sourceSha,WORKER:"pino-team-os-staging",GITHUB_RUN_ID:r.runId});
  for(const change of [{kind:"wrong"},{coreVersion:""},{result:"FAIL"},{productionMutation:true},{sourceSha:"b".repeat(40)}]) assert.throws(()=>run(change));
  writeFileSync(join(out,"extra.json"),"private");
  assert.throws(()=>run({}));
  rmSync(join(out,"extra.json"));
  run({});
  assert.deepEqual(readdirSync(join(dest,"assets")),["app.js"]);
});
