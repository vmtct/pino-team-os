// PAP-3151: qualify only a generated Staging configuration; never mutate protected inputs.
import assert from 'node:assert/strict';
import { existsSync, readFileSync, writeFileSync, mkdtempSync, rmSync } from 'node:fs';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { execFileSync } from 'node:child_process';
import { pathToFileURL } from 'node:url';
import { isDeepStrictEqual } from 'node:util';
import { decision } from './team-supplier-preflight.mjs';
import { assertReviewedProtectedTree } from './team-reviewed-protected-drift.mjs';
import { reviewedRecoveryKind, reviewedRecoveryDescendant, assertReviewedRecoveryBindings, assertReviewedRecoveryTree } from './team-reviewed-recovery.mjs';
import { checklistRuntimeFlag, checklistCoreVersion } from './pap2489-checklist-runtime-guarded-inputs.mjs';
import { additionalCenterKey } from './pap1431-shift-guarded-inputs.mjs';
import { shiftLeadFlag, shiftLeadPin, shiftLeadSupplierPin } from './pap944-shift-lead-guarded-inputs.mjs';

import {contractEvidence} from './supplier-contracts.mjs';
import {projectReviewedAvatarTransition} from './team-reviewed-avatar-transition.mjs';
import {projectReviewedExtraTimeTransition} from './team-reviewed-extra-time-transition.mjs';
const reviewedSource='a873aedd2e708551063373b2f0bb6ca9e4d305ec';
const emitter={
  '.github/workflows/candidate-staging-deploy.yml':'a9f203365a4b9ffeca4c4767eb6ca6ed14bc9078',
  'scripts/production-authority/core-cd-v2-integrated.node-test.mjs':'6c825b65070a57037c964b7736117e25e51af907',
  'scripts/emit-supplier-contracts.mjs':'733a291484428b7a7259081c2e417353164d5dc6',
  'scripts/supplier-contracts.mjs':'0f77bde8ffcf7e238d6327666648acf3a1199c60',
  'scripts/supplier-contracts.node-test.mjs':'61396eb1a9d9cd300e5034b1785f146c8a40823e'
};
export function verifyContracts(source,proof,base,current) {
  const blobs=t=>{
    protectedTree(t);
    return t.tree.filter(x=>x.type!=='tree');
  };
  const live=blobs(current), prior=blobs(base);
  const expected=contractEvidence(source,live);
  assert.deepEqual(proof,expected,'Core contract evidence mismatch');
  // Recompute the live receipt first. Project only the exact, independently
  // reviewed PAP-3181 and PAP-3182 changes for comparison; no live binding or pin is edited.
  const comparable=projectReviewedExtraTimeTransition(source,prior,projectReviewedAvatarTransition(source,prior,live));
  assert.deepEqual(contractEvidence(source,comparable).contracts,contractEvidence(reviewedSource,prior).contracts,'Core module contract drift');
  for(const [path,sha] of Object.entries(emitter)){
    const file=live.find(x=>x.path===path);
    assert(file?.sha===sha && file.mode==='100644','Unreviewed emitter');
  }
  // Only domain-local Pinoria changes and documentation may accompany the reviewed emitter.
  const remaining=rows=>Object.fromEntries(rows.filter(x=>!Object.hasOwn(emitter,x.path) &&
    !/^(docs\/|src\/modules\/pinoria\/|src\/transport\/tos\/house-ads\.ts$)/.test(x.path))
    .map(x=>[x.path,[x.mode,x.type,x.sha]]));
  const expectedTree=remaining(prior), actualTree=remaining(comparable);
  // PAP-3180: reviewed connector validation tests only. Keep every other test in scope.
  const tvTest='test/pinoria-tv-spatial-config.test.ts';
  if (isDeepStrictEqual(expectedTree[tvTest],['100644','blob','017a7c2b3a7f7bcdde62fab5748e27c4d172a283']) &&
      isDeepStrictEqual(actualTree[tvTest],['100644','blob','b5563bb93616df80038816bb237abeb7ba8e7979'])) {
    expectedTree[tvTest]=actualTree[tvTest];
  }
  assert.deepEqual(actualTree,expectedTree,'Unreviewed shared runtime drift');
}

const cameraPin = 'TOS_SHIFT_RUNTIME_CORE_VERSION_ID';
const repo = 'vmtct/pino-core';
const sha = /^[a-f0-9]{40}$/;
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
const requiredJobs = ['Core governance, migrations and typecheck', 'Fast feedback (lint, typecheck, reviewer boundary)', ...[1,2,3,4].map(i=> 'Core Vitest shard '+i+'/4'), 'validate'];
const protectedPath = p => /^(\.github\/workflows\/(ci|candidate-staging-deploy)\.yml|package(-lock)?\.json|vitest[^/]*|scripts\/.*(staging-cd|staging-deployment-attestation)|(?:src|test|ops|scripts)\/.*(?:checklist|camera|timekeeping|shift-runtime))/i.test(p);

function provenance(response, id) {
  const v = response?.result;
  assert(response?.success === true && v?.id === id && uuid.test(id), 'Core version metadata mismatch');
  const m = /^staging sha=([a-f0-9]{40}) run=([0-9]+)$/.exec(v.annotations?.['workers/message'] ?? '');
  assert(m && v.annotations?.['workers/tag'] === 'staging-'+m[1].slice(0,12), 'Core version provenance missing');
  return {source:m[1], run:m[2]};
}
function normalize(value) {
  if (Array.isArray(value)) return value.map(normalize);
  if (value && typeof value === 'object') return Object.fromEntries(Object.keys(value).sort().map(k=>[k,normalize(value[k])]));
  return value;
}
function bindings(response) {
  const rows = response?.result?.resources?.bindings;
  assert(Array.isArray(rows) && rows.length > 0 && rows.every(b=>b.name && b.type) && new Set(rows.map(b=>b.name)).size === rows.length, 'Core bindings unavailable or ambiguous');
  assert(rows.some(b=>b.name === 'APP_ENV' && b.type === 'plain_text' && b.text === 'staging'), 'Core is not Staging');
  return rows.map(b=> b.type === 'secret_text' ? {name:b.name,type:b.type} : normalize(b)).sort((a,b)=>a.name.localeCompare(b.name));
}
function protectedTree(tree) {
  assert(tree?.truncated === false && Array.isArray(tree.tree), 'Core tree incomplete');
  const entries = tree.tree.filter(x=>x.type === 'blob' && protectedPath(x.path));
  assert(entries.some(x=>x.path === '.github/workflows/ci.yml') &&
    entries.some(x=>x.path === 'scripts/pap2484-checklist-cd-guard.node-test.mjs') &&
    entries.some(x=>x.path === 'ops/pap2473-camera-staging-identity.node-test.mjs'), 'Required Core protected tests absent');
  return Object.fromEntries(entries.sort((a,b)=>a.path.localeCompare(b.path)).map(x=>[x.path,x.sha]));
}
function checkRun(run, path, source, events) {
  assert(run?.path === path && run.head_sha === source && run.head_branch === 'main' &&
    events.includes(run.event) && run.status === 'completed' && run.conclusion === 'success', 'Core workflow evidence mismatch');
}
// PAP-944: legacy exceptions never apply to Shift Lead. Only reviewed TV files
// may differ. Shared code, migrations, ACL and release tooling require review.
// PAP-3151: reviewed Companion migration guard and additive self-history projection.
const historyPath = 'src/modules/workforce/application/timekeeping-service.ts';
const reviewed = {
  'package.json':['f344297101acd961e3619de8b41411586942bdf2','8c4ee069716ba873669d49fe736a91380647e79b'],
  'scripts/staging-cd-guard.mjs':['6769d2e17e72814832baa5bafe2fb2cfc7536a21','26e9e8bfd2a4ecdd65b549320d9cc68fc4778da8'],
  'scripts/staging-cd-guard.node-test.mjs':['2423a03ef38250e72c06f552e56ca3264ca3bd7d','ab0f32660c20141ef1c1e68d3d3b5310470cf4ed'],
  [historyPath]:['4bfc2852e6b11564d6da691658ce39759f95307b','4241dbd74dcde3ca0fd42fe07dd85f9d84d1a2d0']
};
export function reviewedProjection(before,after,source,lead=false) {
  if (isDeepStrictEqual(before,after)) return true;
  if (source !== 'a873aedd2e708551063373b2f0bb6ca9e4d305ec') return false;
  const expected = {...before};
  for (const [path,[oldHash,newHash]] of Object.entries(reviewed)) {
    if (lead && path !== historyPath) continue;
    if (lead) {
      if (before[path]?.[2] !== oldHash) return false;
      expected[path] = [before[path][0],before[path][1],newHash];
    } else {
      if (before[path] !== oldHash) return false;
      expected[path] = newHash;
    }
  }
  return isDeepStrictEqual(expected,after);
}

function leadTree(snapshot) {
  protectedTree(snapshot);
  const entries = snapshot.tree.filter(x => x.type !== 'tree' &&
    !['src/modules/pinoria/application/house-ad-store.ts','src/transport/tos/house-ads.ts'].includes(x.path));
  assert(entries.some(x => x.path.startsWith('src/')), 'Missing Core runtime');
  assert(entries.every(x => sha.test(x.sha)), 'Invalid Core blob');
  return Object.fromEntries(entries.map(x => [x.path,[x.type,x.mode,x.sha]]));
}

async function verifyLegacy(anchors,live,current,now,evidence) {
  assert(anchors.length === 1 && uuid.test(anchors[0]), 'No unique approved Core anchor');
  const baseline = await evidence.version(anchors[0]);
  const old = provenance(baseline, anchors[0]);
  assert(old.source !== now.source, 'Same-source version drift requires explicit review');
  const recovery = reviewedRecoveryKind(anchors[0], live, old, now);
  const bridge = recovery ? null : reviewedRecoveryDescendant(anchors[0], live, old, now);
  // The exact approved binding delta is cumulative from the immutable input.
  // It proves the same normalized bindings as the reviewed reference; no
  // additional binding change or secret pin mutation is authorized.
  if (recovery || bridge) assertReviewedRecoveryBindings(bindings(baseline),bindings(current));
  else assert.deepEqual(bindings(current), bindings(baseline), 'Core binding drift requires explicit review');
  const ancestry = await evidence.compare(old.source, now.source);
  assert(ancestry?.status === 'ahead' && ancestry?.merge_base_commit?.sha === old.source, 'Core candidate is not a descendant of approved anchor');
  const [oldTree,newTree] = await Promise.all([evidence.tree(old.source), evidence.tree(now.source)]);
  const before = protectedTree(oldTree), after = protectedTree(newTree);
  if (recovery) assertReviewedRecoveryTree(before,after,recovery);
  else if (bridge) {
    const [descendant,referenceTree] = await Promise.all([
      evidence.compare(bridge.source, now.source), evidence.tree(bridge.source)
    ]);
    assert(descendant?.status === 'ahead' && descendant?.merge_base_commit?.sha === bridge.source,
      'Core candidate is not a descendant of reviewed recovery');
    const reference = protectedTree(referenceTree);
    assertReviewedRecoveryTree(before,reference,bridge.kind);
    assert(reviewedProjection(reference,after,now.source),'Core protected tree changed since reviewed recovery');
  } else assertReviewedProtectedTree(before,after);
}

export async function qualify(config, deployment, expected, evidence) {
  const initial = decision(config, deployment, expected);
  if (initial[0] === 'READY') return config;
  assert(initial[0] === 'WAITING_CORE' || initial[1] === 'CONFLICTING_PINS', 'Core admission is not eligible for requalification');
  assert(config.name === 'pino-team-os-staging' && config.vars.APP_ENV === 'staging', 'Only Team Staging may requalify');
  const live = deployment.result.deployments[0].versions[0].version_id;
  const lead=shiftLeadSupplierPin(config);
  const legacy = {...config,vars:{...config.vars}};
  delete legacy.vars[shiftLeadFlag];
  delete legacy.vars[shiftLeadPin];
  assert(decision(legacy,deployment,expected)[0] !== 'BLOCKED','Invalid legacy anchor');
  const keys = [config.vars[checklistRuntimeFlag] === 'enabled' && checklistCoreVersion,
    Object.hasOwn(config.vars, additionalCenterKey) && cameraPin].filter(Boolean);
  const anchors = [...new Set(keys.map(k=>config.vars[k]))];
  const current = await evidence.version(live);
  const now = provenance(current,live);
  const receipt = await evidence.receipt(now.run);
  let reviewSource=now.source;
  if (receipt?.contracts !== undefined) {
    const diff=await evidence.compare(reviewedSource,now.source);
    assert(diff.status==='ahead' && diff.merge_base_commit?.sha===reviewedSource);
    const [base,currentTree]=await Promise.all([evidence.tree(reviewedSource),evidence.tree(now.source)]);
    verifyContracts(now.source,receipt.contracts,base,currentTree);
    reviewSource=reviewedSource;
  }
  if (lead && lead !== live) {
    const prior = await evidence.version(lead);
    const source = provenance(prior,lead).source;
    assert(source !== now.source, 'Same-source Shift Lead drift');
    assert.deepEqual(bindings(current),bindings(prior),'Shift Lead binding drift');
    const diff = await evidence.compare(source,now.source);
    assert(diff?.status === 'ahead' && diff.merge_base_commit?.sha === source,'Invalid Shift Lead ancestry');
    const trees = await Promise.all([evidence.tree(source),evidence.tree(reviewSource)]);
    assert(reviewedProjection(leadTree(trees[0]),leadTree(trees[1]),reviewSource,true),'Shift Lead contract review required');
    keys.push(shiftLeadPin);
  }
  if (anchors.length && anchors[0] !== live) await verifyLegacy(anchors,live,current,{...now,source:reviewSource},evidence);
  const cd = await evidence.run(now.run);
  checkRun(cd,'.github/workflows/candidate-staging-deploy.yml',now.source,['workflow_run','workflow_dispatch','schedule']);
  assert(String(cd.id) === now.run, 'Core CD run identity mismatch');

  assert(receipt?.kind === 'CORE_STAGING_CD_PASS' && receipt.sourceSha === now.source && String(receipt.runId) === now.run &&
    receipt.activeVersionId === live && receipt.trafficPercent === 100 && receipt.productionMutation === false, 'Core CD receipt mismatch');
  const ci = await evidence.ci(now.source);
  checkRun(ci,'.github/workflows/ci.yml',now.source,['push']);
  assert(Date.parse(ci.updated_at) <= Date.parse(cd.updated_at),'Core CI must precede successful CD');
  const jobs = await evidence.jobs(ci.id);
  assert(requiredJobs.every(name=>jobs?.filter(j=>j.name===name && j.conclusion==='success').length===1) &&
    jobs.every(j=>j.conclusion==='success'), 'Core full CI jobs not successful');
  const result = {...config,vars:{...config.vars,...Object.fromEntries(keys.map(k=>[k,live]))}};
  assert.deepEqual(decision(result, deployment, expected),['READY','CORE_VERIFIED']);
  return result;
}

async function main() {
  const {ACCOUNT,CLOUDFLARE_API_TOKEN,CORE_RELEASE_GH_TOKEN,EXPECTED_CORE=''} = process.env;
  assert(ACCOUNT && CLOUDFLARE_API_TOKEN,'Cloudflare read credential missing');
  const configFile = '.wrangler.guarded-staging.generated.json';
  const cfBase = 'https://api.cloudflare.com/client/v4/accounts/'+ACCOUNT+'/workers/scripts/pino-core-staging/';
  async function get(url,token) {
    const res = await fetch(url,{headers:{Authorization:'Bearer '+token,Accept:'application/json'},redirect:'error',signal:AbortSignal.timeout(20000)});
    assert(res.ok,'Supplier read failed: HTTP '+res.status);
    return res.json();
  }
  const cf = suffix=>get(cfBase+suffix,CLOUDFLARE_API_TOKEN);
  const gh = suffix=>{assert(CORE_RELEASE_GH_TOKEN,'Core release read credential missing');return get('https://api.github.com/repos/'+repo+'/'+suffix,CORE_RELEASE_GH_TOKEN);};
  const evidence = {
    version:id=>cf('versions/'+id),
    compare:(a,b)=>gh('compare/'+a+'...'+b+'?per_page=1'),
    tree:s=>gh('git/trees/'+s+'?recursive=1'),
    run:id=>gh('actions/runs/'+id),
    ci:async s=>{
      const page=await gh('actions/workflows/ci.yml/runs?branch=main&event=push&status=success&head_sha='+s+'&per_page=100');
      const runs=page.workflow_runs?.filter(r=>r.head_sha===s && r.conclusion==='success');
      assert(runs?.length && page.total_count<=100,'Exact Core CI run absent or ambiguous');
      return runs[0];
    },
    jobs:async id=>{const page=await gh('actions/runs/'+id+'/jobs?per_page=100');assert(page.total_count===page.jobs?.length,'Core CI jobs incomplete');return page.jobs;},
    receipt:id=>{
      assert(CORE_RELEASE_GH_TOKEN,'Core release read credential missing');
      const dir=mkdtempSync(join(tmpdir(),'pino-core-receipt-'));
      try {
        execFileSync('gh',['run','download',String(id),'--repo',repo,'--name','core-staging-cd-receipts','--dir',dir],{env:{...process.env,GH_TOKEN:CORE_RELEASE_GH_TOKEN},stdio:'ignore',timeout:60000});
        const receipt=JSON.parse(readFileSync(join(dir,'staging-release-receipt.json'),'utf8'));
        const proof=join(dir,'supplier-contracts.json');
        return {...receipt,contracts:existsSync(proof)?JSON.parse(readFileSync(proof,'utf8')):undefined};
      } finally { rmSync(dir,{recursive:true,force:true}); }
    }
  };
  const config=JSON.parse(readFileSync(configFile,'utf8'));
  const deployment=await cf('deployments?per_page=1');
  const result=await qualify(config,deployment,EXPECTED_CORE,evidence);
  if(result!==config) {
    // A second serving read + downstream CAS are mandatory. Never update secret pins.
    assert.deepEqual(decision(result,await cf('deployments?per_page=1'),EXPECTED_CORE),['READY','CORE_VERIFIED']);
    writeFileSync(configFile,JSON.stringify(result),{mode:0o600});
    console.log('CORE_SUPPLIER_REQUALIFIED: independent receipt, full CI, protected contract and bindings verified');
  } else console.log('CORE_SUPPLIER_ALREADY_PINNED');
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href) {
  try { await main(); } catch(e) {
    // No API response, binding values or credential material in logs.
    const safeReasons = new Set(['Core admission is not eligible for requalification','No unique approved Core anchor',
      'Core version metadata mismatch','Core version provenance missing','Same-source version drift requires explicit review',
      'Core is not Staging','Core bindings unavailable or ambiguous','Core binding drift requires explicit review',
      'Reviewed recovery requires exactly one known binding addition','Reviewed recovery binding identity mismatch','Unreviewed Core binding drift',
      'Core candidate is not a descendant of approved anchor','Core candidate is not a descendant of reviewed recovery',
      'Core protected tree changed since reviewed recovery','Core tree incomplete','Required Core protected tests absent',
      'Unreviewed Core protected tree drift','Reviewed recovery protected blob mismatch','Core protected contract/test drift requires explicit review',
      'Core contract evidence mismatch','Core module contract drift','Unreviewed shared runtime drift','Unreviewed emitter','Reviewed Avatar baseline mismatch','Reviewed Avatar transition mismatch','Reviewed Extra-Time baseline mismatch','Reviewed Extra-Time transition mismatch','Core workflow evidence mismatch','Core CD run identity mismatch','Core CD receipt mismatch','Exact Core CI run absent or ambiguous',
      'Core CI must precede successful CD','Core full CI jobs not successful','Core CI jobs incomplete',
      'Cloudflare read credential missing','Core release read credential missing']);
    const reason = safeReasons.has(e.message) ? e.message : /^Supplier read failed: HTTP [0-9]{3}$/.test(e.message) ? e.message :
      e.code==='ERR_ASSERTION'?'proof or compatibility check failed':'supplier evidence unavailable';
    console.error('CORE_SUPPLIER_REQUALIFICATION_BLOCKED:',reason);
    process.exitCode=1;
  }
}
