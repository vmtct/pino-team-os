import {test} from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {prepareM11ProductionConfig,M11_ADDITIONAL_CORE_BINDINGS} from './team-m11-production-config.mjs';
const original=JSON.parse(readFileSync(new URL('../wrangler.jsonc',import.meta.url),'utf8').replace(/^\s*\/\/.*$/gm,''));
test('M11 exact existing production wrapper, 9+4 bindings, flags OFF; no pilot config mutation',()=>{
 const before=structuredClone(original);const r=prepareM11ProductionConfig(original);
 assert.deepEqual(original,before);assert.equal(r.config.main,original.main);assert.deepEqual(r.config.assets,original.assets);
 assert.deepEqual(r.config.services.slice(0,9),original.services);assert.deepEqual(r.config.services.slice(9),M11_ADDITIONAL_CORE_BINDINGS);
 assert.equal(r.config.vars.APP_ENV,'production');assert.equal(r.config.vars.HO_PRODUCTION_ADMISSION,'disabled');
 assert.equal(r.config.vars.HO_PRODUCTION_ACCESS_READS,'disabled');assert.equal(r.config.vars.HO_PRODUCTION_NATIVE_BE,'disabled');assert.equal(r.config.vars.BO_PRODUCTION_NATIVE_BE,'disabled');assert.equal(r.config.vars.TOS_PRODUCTION_ADMISSION,'disabled');assert.equal(r.config.vars.TOS_PRODUCTION_NATIVE_BE,'disabled');assert.equal(r.config.vars.TOS_PRODUCTION_RECEPTION_BE,'disabled');assert.equal(r.config.vars.TOS_PRODUCTION_PASS_WRITE,'disabled');assert.equal(r.config.vars.TOS_PRODUCTION_CONTEXT_READS,'disabled');assert.equal(r.config.vars.TOS_PRODUCTION_STATION_READS,'disabled');assert.equal(r.config.vars.TOS_PRODUCTION_CLASSROOM_READS,'disabled');assert.equal(r.config.vars.TEAM_M11_SHELL_ONLY,'disabled');
 assert.equal(r.config.workers_dev,false);assert.equal(r.config.preview_urls,false);
 assert.equal(r.sendable,false);assert.equal(r.hostedAuthorized,false);assert.equal(r.productionAuthorized,false);
});
test('M11 config rejects staging sources, bypasses, new routes, already-active admission and unknown binding',()=>{
 for(const mut of [
  c=>c.name='pino-team-os-staging', c=>c.main='.open-next/worker.js',
  c=>c.vars.APP_ENV='staging', c=>c.vars.PINORIA_TOS_STAGING_BYPASS='enabled',
  c=>c.routes=[],c=>c.vars.HO_PRODUCTION_ADMISSION='enabled',c=>c.services[0].service='pino-core-staging',
  c=>c.services[0].entrypoint='UnknownControlPlane',c=>c.services.push(c.services[0])
 ]){const c=structuredClone(original);mut(c);assert.throws(()=>prepareM11ProductionConfig(c),/M11_BASE_PRODUCTION_CONFIG_MISMATCH/);}
});
