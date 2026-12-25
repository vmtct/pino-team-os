import assert from "node:assert/strict";
import {cpSync,lstatSync,readFileSync,readdirSync} from "node:fs";
import {join} from "node:path";
import {pathToFileURL} from "node:url";

export function archive(output,assets,dest,r,env) {
  assert.equal(env.WORKER,"pino-team-os-staging");
  assert.equal(r.kind,"TEAM_GUARDED_STAGING_CD");
  assert.equal(r.productionMutation,false);
  assert.equal(r.result,"SERVING_BOUNDARY_PASS");
  assert.match(r.coreVersion,/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.match(r.activeVersionId,/^[0-9a-f]{8}(-[0-9a-f]{4}){3}-[0-9a-f]{12}$/);
  assert.match(r.sourceSha,/^[0-9a-f]{40}$/);
  assert.equal(r.sourceSha,env.SHA);
  assert.equal(r.runId,env.GITHUB_RUN_ID);
  for (const dir of [output,assets]) {
    assert(lstatSync(dir).isDirectory());
    const entries=readdirSync(dir,{recursive:true,withFileTypes:true});
    assert(entries.some(e=>e.isFile()));
    for (const e of entries) {
      assert(e.isFile()||e.isDirectory());
      assert(!/^\.env|^\.dev\.vars|\.(pem|key)$/i.test(e.name));
      if(dir===output) assert(e.isFile() && /^(worker(\.team-staging)?\.m?js(\.map)?|README\.md)$/.test(e.name));
    }
  }
  const modules=readdirSync(output).filter(n=>/\.m?js$/.test(n));
  assert.equal(modules.length,1);
  cpSync(join(output,modules[0]),join(dest,"worker",modules[0]));
  cpSync(assets,join(dest,"assets"),{recursive:true,filter:p=>!p.endsWith(".map")});
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href)
  archive(...process.argv.slice(2),JSON.parse(readFileSync("receipt.json")),process.env);
