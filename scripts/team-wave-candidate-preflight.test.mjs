import assert from 'node:assert/strict';
import test from 'node:test';
import { readFileSync, mkdtempSync, mkdirSync, writeFileSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import ts from 'typescript';
import { prepareCandidateConfig, manifest, CONFIG_SHA, SCOPE } from './team-wave-candidate-preflight.mjs';

const source=readFileSync('wrangler.jsonc','utf8');
const altered=fn=>{const p=ts.parseConfigFileTextToJson('wrangler.jsonc',source).config; fn(p); return JSON.stringify(p);};
test('canonical source produces exact deterministic overlay and only two flags',()=>{
  const r=prepareCandidateConfig(source);
  const b=ts.parseConfigFileTextToJson('wrangler.jsonc',source).config, c=JSON.parse(r.body);
  assert.equal(r.configSha256,CONFIG_SHA);
  assert.equal(c.vars.APP_ENV,'production'); assert.equal(c.vars.BO_PRODUCTION_NATIVE_READS,SCOPE);
  delete c.vars.APP_ENV; delete c.vars.BO_PRODUCTION_NATIVE_READS; assert.deepEqual(c,b);
  assert.equal(prepareCandidateConfig(source).body,r.body);
});
for (const [name, fn] of [
  ['existing native flag',b=>b.vars.BO_PRODUCTION_NATIVE_READS='workforce-read-v1'],
  ['UI-only bypass',b=>b.vars.BO_UI_ONLY='enabled'],
  ['HO widened',b=>b.vars.HO_PRODUCTION_ADMISSION='enabled'],
  ['fixture flag',b=>b.vars.STAGING_BYPASS='1'],
  ['D1 added',b=>b.d1_databases=[]],
  ['route added',b=>b.routes=[]],
  ['binding removed',b=>b.services.pop()],
  ['binding retargeted',b=>b.services[0].service='pino-core-staging'],
  ['unreviewed config drift',b=>b.keep_vars=false]
]) test('rejects '+name,()=>assert.throws(()=>prepareCandidateConfig(altered(fn))));
test('rejects invalid JSONC',()=>assert.throws(()=>prepareCandidateConfig('{ broken')));
test('bundle manifest stable, ordered and content sensitive',()=>{
  const d=mkdtempSync(join(tmpdir(),'wave-test-'));
  try {
    mkdirSync(join(d,'nested')); writeFileSync(join(d,'z.js'),'x'); writeFileSync(join(d,'nested','a.txt'),'abc');
    const a=manifest(d); assert.deepEqual(a.map(f=>f.path),['nested/a.txt','z.js']);
    assert.deepEqual(a,manifest(d)); writeFileSync(join(d,'z.js'),'y'); assert.notDeepEqual(a,manifest(d));
  } finally {rmSync(d,{recursive:true,force:true});}
});
test('rejects empty or missing executable bundle',()=>{
  const d=mkdtempSync(join(tmpdir(),'wave-test-'));
  try {writeFileSync(join(d,'worker.js'),''); assert.throws(()=>manifest(d),/MISSING_WORKER_BUNDLE/);}
  finally {rmSync(d,{recursive:true,force:true});}
});
