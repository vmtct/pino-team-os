import test from 'node:test';
import assert from 'node:assert/strict';
import { mkdtempSync, mkdirSync, writeFileSync, readFileSync, rmSync } from 'node:fs';
import { join, resolve } from 'node:path';
import { tmpdir } from 'node:os';
import { fileURLToPath } from 'node:url';
import { spawnSync } from 'node:child_process';

const script = fileURLToPath(new URL('./check-bo-public-views-reproducible.mjs', import.meta.url));
const asset = 'public/bo-ui-replica/bo-public-views.js';
function fixture(t, { output = 'canonical\n', tracked = true, failure = false } = {}) {
  const dir = mkdtempSync(join(tmpdir(), 'pap2609-'));
  t.after(() => rmSync(dir, {recursive:true, force:true}));
  const git = (...args) => {
    const r = spawnSync('git',args,{cwd:dir,encoding:'utf8'});
    assert.equal(r.status,0,r.stderr);
    return r.stdout.trim();
  };
  git('init','-q');
  git('config','user.name','PAP2609 Test');
  git('config','user.email','pap2609@example.invalid');
  git('config','core.autocrlf','false');
  mkdirSync(join(dir,'public/bo-ui-replica'),{recursive:true});
  mkdirSync(join(dir,'scripts'));
  if (tracked) writeFileSync(join(dir,asset),'canonical\n');
  writeFileSync(join(dir,'scripts/build-bo-public-views.mjs'),
    failure ? 'process.exit(7);\n' :
      'import {writeFileSync} from "node:fs"; writeFileSync('+JSON.stringify(asset)+','+JSON.stringify(output)+');\n');
  git('add','.');
  git('commit','-qm','fixture');
  return {dir, git, run:()=>spawnSync(process.execPath,[script],{cwd:dir,encoding:'utf8'}), path:resolve(dir,asset)};
}
test('locked deterministic generation passes and leaves tracked bundle clean',t=>{
  const f=fixture(t),r=f.run();
  assert.equal(r.status,0,r.stderr);
  assert.match(r.stdout,/BO_GENERATED_SOURCE_REPRODUCIBLE [0-9a-f]{40}/);
  assert.equal(f.git('status','--porcelain'),'');
});
test('stale committed bundle fails closed and preserves regenerated evidence',t=>{
  const f=fixture(t,{output:'changed\n'}),r=f.run();
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/GENERATED_SOURCE_DRIFT .*expected=[0-9a-f]{40} actual=[0-9a-f]{40}/);
  assert.equal(readFileSync(f.path,'utf8'),'changed\n');
  assert.match(f.git('status','--porcelain'),/bo-public-views\.js/);
});
test('dirty tracked bundle is rejected before generation',t=>{
  const f=fixture(t);writeFileSync(f.path,'local edit\n');const r=f.run();
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/GENERATED_SOURCE_NOT_CLEAN_BEFORE_BUILD/);
  assert.equal(readFileSync(f.path,'utf8'),'local edit\n');
});
test('staged tracked edit is rejected before generation',t=>{
  const f=fixture(t);writeFileSync(f.path,'staged edit\n');f.git('add',asset);const r=f.run();
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/GENERATED_SOURCE_NOT_CLEAN_BEFORE_BUILD/);
  assert.equal(readFileSync(f.path,'utf8'),'staged edit\n');
});
test('untracked or absent committed asset is rejected',t=>{
  const f=fixture(t,{tracked:false}),r=f.run();
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/BO_GENERATED_SOURCE_HOLD/);
});
test('generator failure cannot be treated as reproducibility success',t=>{
  const f=fixture(t,{failure:true}),r=f.run();
  assert.notEqual(r.status,0);
  assert.match(r.stderr,/CANONICAL_GENERATOR_FAILED/);
  assert.doesNotMatch(r.stdout,/BO_GENERATED_SOURCE_REPRODUCIBLE/);
});
