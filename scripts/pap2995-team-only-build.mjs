import {execFileSync} from "node:child_process";
import {cpSync,existsSync,mkdtempSync,readFileSync,writeFileSync} from "node:fs";
import {join} from "node:path";
import {tmpdir} from "node:os";
import assert from "node:assert/strict";

const root = mkdtempSync(join(tmpdir(),"pino-team-only-"));
console.log("Isolated Team build",root);
const excluded = ["app/ho","public/ho-authority-source","wrangler.ho-staging.json",
  "worker.ho-production.mjs","worker.ho-staging.mjs","scripts/build-ho-authority.mjs",".github"];
const archive = join(root,"source.tar");
execFileSync("git",["archive","--format=tar","-o",archive,"HEAD"]);
execFileSync("tar",["-xf",archive,...excluded.map(p=>"--exclude="+p)],{cwd:root});
for(const p of excluded) assert(!existsSync(join(root,p)),p);
const config=join(root,"tsconfig.json");
const ts=JSON.parse(readFileSync(config,"utf8"));
ts.include=["next-env.d.ts",".next/types/**/*.ts","app/**/*.ts","app/**/*.tsx","lib/**/*.ts","lib/**/*.tsx","middleware.ts","*.d.ts"];
ts.exclude=[...ts.exclude,"**/*.test.*","**/*.spec.*"];
writeFileSync(config,JSON.stringify(ts,null,2)+"\n");
const run=(cmd,args)=>execFileSync(cmd,args,{cwd:root,stdio:"inherit",env:{...process.env,NEXT_TELEMETRY_DISABLED:"1"}});
const npm=(args)=>process.platform==="win32"?run("cmd.exe",["/d","/c","npm",...args]):run("npm",args);
npm(["ci","--no-audit","--no-fund","--prefer-offline"]);
run(process.execPath,["--import","tsx","--test","lib/pap2995-team-import-boundary.test.ts","lib/pap2987-bo-import-boundary.test.ts"]);
const worker=JSON.parse(readFileSync(join(root,"wrangler.team-staging.json"),"utf8"));
assert.equal(worker.name,"pino-team-os-staging");
assert.equal(worker.vars.APP_ENV,"staging");
assert.equal(worker.main,"worker.team-staging.mjs");
assert(worker.services.length && worker.services.every(binding=>binding.service==="pino-core-staging"));
assert(worker.services.every(b=>!b.binding.startsWith("PINO_HO_") && b.entrypoint), "Team requires named Core entrypoints and no private HO bindings");
assert(!worker.routes && !worker.route && !worker.workers_dev && !worker.preview_urls);
writeFileSync(join(root,"wrangler.json"),JSON.stringify(worker));
npm(["exec","--offline","--","opennextjs-cloudflare","build"]);
run(process.execPath,["scripts/pap659-package-provenance.mjs",".next",".open-next/assets"]);
npm(["exec","--offline","--","wrangler","deploy","--dry-run","--config","wrangler.json"]);
const routes=Object.keys(JSON.parse(readFileSync(join(root,".next/server/app-paths-manifest.json"),"utf8")));
for(const name of ["bo","tos"]) assert(routes.some(r=>r.startsWith("/"+name+"/")&&r.endsWith("/page")),name);
assert(!routes.some(r=>r.startsWith("/ho/")));
console.log("Team build passed without HO pages or HO Worker configuration");

if(process.argv.includes("--export-release")){
  // Export only verified output. Never reuse a previous job's build.
  for(const dir of [".next",".open-next"]) assert(!existsSync(dir),dir+" already exists");
  for(const dir of [".next",".open-next"]){
    cpSync(join(root,dir),dir,{recursive:true,force:false,errorOnExist:true,verbatimSymlinks:true});
  }
  assert(existsSync(".open-next/worker.js"));
}
