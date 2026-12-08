import assert from 'node:assert/strict';
import { createHash } from 'node:crypto';
import { spawnSync } from 'node:child_process';
import { mkdirSync, readFileSync, writeFileSync, unlinkSync, readdirSync, statSync } from 'node:fs';
import { join, relative, resolve, isAbsolute } from 'node:path';
import { fileURLToPath } from 'node:url';
import ts from 'typescript';
import { createBuildManifestProvenance } from './pap659-build-provenance.mjs';

// PAP-2606: exact, previously approved read-only BO pilot. Local-only proof;
// no credentials, provider upload, serving changes or release authorization.
export const SCOPE = 'workforce-read-v1';
export const CONFIG_SHA = '74a7d192660e0efcfa916b61044240bdaa8052138f0331faef3c2557a96711e5';
export const ROUTES = ['/bo/workforce-availability', '/bo/workforce-assignments'];
const services = [
  ['PINO_CORE','pino-core','FounderControlPlane'],
  ['PINO_WORKFORCE_CORE','pino-core','WorkforceControlPlane'],
  ['PINO_BO_CORE','pino-core','BoAccessControlPlane'],
  ['PINO_STAFF_REGISTRATION_CORE','pino-core','StaffRegistrationControlPlane'],
  ['PINO_TOS_LEARNING_CORE','pino-core','TosLearningControlPlane'],
  ['PINO_STAFF_PASSWORD_CORE','pino-core','StaffPasswordControlPlane'],
  ['PINO_PINORIA_TV_CORE','pino-core','PinoriaTvControlPlane'],
  ['PINO_TV_RUNTIME_CORE','pino-core','DisplayRuntimeControlPlane'],
  ['PINO_ACCESS_SYNC','pino-access-evaluator','AccessSyncControlPlane']
];
const sha = bytes => createHash('sha256').update(bytes).digest('hex');

export function prepareCandidateConfig(source) {
  const parsed = ts.parseConfigFileTextToJson('wrangler.jsonc', source);
  assert.equal(parsed.error, undefined, 'INVALID_CANONICAL_CONFIG');
  const b = parsed.config;
  assert.equal(b.name, 'pino-team-os');
  assert.equal(b.vars.HO_PRODUCTION_ADMISSION, 'disabled');
  assert.equal(b.vars.HO_PRODUCTION_FOUNDER_USER_IDS, '');
  for (const key of ['APP_ENV','BO_PRODUCTION_NATIVE_READS','BO_UI_ONLY']) {
    assert.equal(b.vars[key], undefined, 'BASELINE_FLAG_NOT_DEFAULT_OFF: ' + key);
  }
  assert.equal(b.routes, undefined);
  assert.equal(b.d1_databases, undefined);
  assert.ok(!Object.keys(b.vars).some(k => /FIXTURE|STAGE_REVIEW|STAGING_BYPASS|M1_REVIEW/.test(k)));
  assert.deepEqual(b.services.map(x => [x.binding,x.service,x.entrypoint]), services);
  const c = structuredClone(b);
  c.vars.APP_ENV = 'production';
  c.vars.BO_PRODUCTION_NATIVE_READS = SCOPE;
  const restored = structuredClone(c);
  delete restored.vars.APP_ENV;
  delete restored.vars.BO_PRODUCTION_NATIVE_READS;
  assert.deepEqual(restored, b);
  const body = JSON.stringify(c, null, 2) + '\n';
  // Explicit pilot scope pin; a changed config is a new review, not implicit admission.
  assert.equal(sha(body), CONFIG_SHA, 'EXACT_PILOT_CONFIG_DRIFT');
  return { body, configSha256: sha(body), baselineConfigSha256: sha(source) };
}

export function manifest(dir) {
  const files = [];
  function walk(base) {
    for (const e of readdirSync(base, { withFileTypes: true })) {
      const p = join(base, e.name);
      if (e.isDirectory()) walk(p);
      else {
        assert.ok(e.isFile(), 'UNEXPECTED_BUNDLE_ENTRY');
        files.push({ path: relative(dir, p).split('\\').join('/'), bytes: statSync(p).size, sha256: sha(readFileSync(p)) });
      }
    }
  }
  walk(dir);
  files.sort((a,b) => a.path < b.path ? -1 : a.path > b.path ? 1 : 0);
  assert.ok(files.some(f => /\.(?:m?js)$/.test(f.path) && f.bytes > 0), 'MISSING_WORKER_BUNDLE');
  return files;
}
function run(command,args, options={}) {
  const r = spawnSync(command,args,{encoding:'utf8',...options});
  if (r.error || r.status !== 0) throw Error(command + ' failed: ' + (r.error?.message ?? r.status));
  return r.stdout?.trim();
}
export async function preflight(evidenceDir, expectedSource) {
  assert.match(expectedSource, /^[0-9a-f]{40}$/, 'EXACT_SOURCE_REQUIRED');
  const root = run('git',['rev-parse','--show-toplevel']);
  const git = (...args) => run('git',args,{cwd:root});
  assert.equal(git('rev-parse','HEAD'), expectedSource);
  assert.equal(git('status','--porcelain=v1'), '', 'DIRTY_CANDIDATE_SOURCE');
  const tree = git('rev-parse','HEAD^{tree}');
  const out = resolve(evidenceDir);
  const rel = relative(root,out);
  assert.ok(rel && (rel.startsWith('..' + (process.platform === 'win32' ? '\\' : '/')) || rel === '..' || isAbsolute(rel)), 'EVIDENCE_MUST_BE_OUTSIDE_REPO');
  mkdirSync(out, { recursive: true });
  const cfg = prepareCandidateConfig(readFileSync(join(root,'wrangler.jsonc'),'utf8'));
  const next = await createBuildManifestProvenance(join(root,'.next'));
  const nextReceipt = readFileSync(join(root,'.next/pap659-build-provenance.json'),'utf8');
  const packedReceipt = readFileSync(join(root,'.open-next/assets/pap659-build-provenance.json'),'utf8');
  assert.deepEqual(JSON.parse(nextReceipt), next, 'NEXT_PROVENANCE_MISMATCH');
  assert.equal(packedReceipt, nextReceipt, 'PACKAGED_PROVENANCE_MISMATCH');
  for (const file of ['.open-next/worker.js','.open-next/server-functions/default/handler.mjs']) {
    assert.ok(statSync(join(root,file)).size > 0, 'MISSING_BUILD_OUTPUT: ' + file);
  }
  const configPath = join(root,'.wrangler.pap2606.candidate.json');
  const bundleDir = join(out,'bundle');
  mkdirSync(bundleDir);
  let created = false;
  try {
    writeFileSync(configPath,cfg.body,{flag:'wx'}); created = true;
    const env = { ...process.env, WRANGLER_SEND_METRICS:'false', CI:'true' };
    for(const k of Object.keys(env)) if (/^(?:CF_|CLOUDFLARE_)/i.test(k)) delete env[k];
    run(process.execPath,[join(root,'node_modules/wrangler/bin/wrangler.js'),'deploy','--dry-run','--no-autoconfig','--config',configPath,'--outdir',bundleDir],{cwd:root,env,stdio:'inherit'});
  } finally {
    if (created) unlinkSync(configPath);
  }
  assert.equal(git('rev-parse','HEAD'),expectedSource);
  assert.equal(git('rev-parse','HEAD^{tree}'),tree);
  assert.equal(git('status','--porcelain=v1'),'', 'POSTBUILD_SOURCE_DRIFT');
  const files = manifest(bundleDir);
  const receipt = { schemaVersion:1, kind:'TEAM_WAVE_LOCAL_DRY_RUN', status:'LOCAL_DRY_RUN_PASS', source:expectedSource, tree, scope:SCOPE, routes:ROUTES, configSha256:cfg.configSha256, baselineConfigSha256:cfg.baselineConfigSha256, buildProvenance:next, bindings:services.length, ho:'disabled', d1:0, bundleManifestSha256:sha(JSON.stringify(files)), providerMutation:false, authenticatedRehearsal:'NOT_RUN', releaseAuthorized:false };
  writeFileSync(join(out,'bundle-manifest.json'),JSON.stringify(files,null,2)+'\n',{flag:'wx'});
  writeFileSync(join(out,'receipt.json'),JSON.stringify(receipt,null,2)+'\n',{flag:'wx'});
  console.log('TEAM_WAVE_LOCAL_DRY_RUN_PASS ' + expectedSource);
  return receipt;
}
if(process.argv[1] && resolve(process.argv[1]) === fileURLToPath(import.meta.url)) {
  try { await preflight(process.argv[2],process.env.SOURCE_SHA ?? ''); }
  catch(error) { console.error('TEAM_WAVE_PREFLIGHT_HOLD ' + error.message); process.exitCode=1; }
}
