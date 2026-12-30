import { readFileSync, appendFileSync } from 'node:fs';
import { pathToFileURL } from 'node:url';
import { setTimeout as delay } from 'node:timers/promises';
import { assertChecklistSupplierVersion, checklistCoreVersion, checklistRuntimeFlag } from './pap2489-checklist-runtime-guarded-inputs.mjs';
import { assertDualCameraSupplierVersion, additionalCenterKey } from './pap1431-shift-guarded-inputs.mjs';

import {shiftLeadSupplierPin,assertShiftLeadSupplierVersion} from './pap944-shift-lead-guarded-inputs.mjs';
const uuid = /^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/;
export function decision(config, response, expected = '') {
  const versions = response?.result?.deployments?.[0]?.versions;
  const live = versions?.[0]?.version_id;
  if (response?.success !== true || !Array.isArray(versions) || versions.length !== 1 ||
      versions[0]?.percentage !== 100 || typeof live !== 'string' || !uuid.test(live))
    return ['BLOCKED', 'CORE_UNVERIFIED'];
  if (expected && expected !== live) return ['BLOCKED', 'CORE_CHANGED'];
  const v = config.vars;
  const checklist = v[checklistRuntimeFlag] === 'enabled' ? v[checklistCoreVersion] : live;
  const camera = Object.hasOwn(v, additionalCenterKey) ? v.TOS_SHIFT_RUNTIME_CORE_VERSION_ID : live;
  let shiftLead;
  try {
    shiftLead=shiftLeadSupplierPin(config);
    assertChecklistSupplierVersion(config, checklist);
    assertDualCameraSupplierVersion(config, camera);
  } catch { return ['BLOCKED', 'INVALID_BINDINGS']; }
  if (Object.hasOwn(v, additionalCenterKey) && v[checklistRuntimeFlag] === 'enabled' && checklist !== camera)
    return ['BLOCKED', 'CONFLICTING_PINS'];
  if(shiftLead&&((v[checklistRuntimeFlag]==='enabled'&&shiftLead!==checklist)||(Object.hasOwn(v,additionalCenterKey)&&shiftLead!==camera)))return ['BLOCKED','CONFLICTING_PINS'];
  if (checklist !== live || camera !== live || (shiftLead&&shiftLead!==live))
    return ['WAITING_CORE', [checklist !== live && 'CHECKLIST', camera !== live && 'DUAL_CAMERA',shiftLead && shiftLead!==live && 'SHIFT_LEAD'].filter(Boolean).join('+')];
  assertChecklistSupplierVersion(config, live);
  assertDualCameraSupplierVersion(config, live);
  assertShiftLeadSupplierVersion(config,live);
  return ['READY', 'CORE_VERIFIED'];
}

// One dispatch, fixed approvals. Never write credentials, update pins or dispatch a second run.
export async function admit(config, probe, report, sleep = delay, expected = '') {
  for (let i = 0; i < 3; i++) {
    const [state, reason] = decision(config, await probe(), expected);
    report(state, reason);
    if (state !== 'WAITING_CORE' || i === 2) return state;
    await sleep(4000);
  }
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) {
  const { ACCOUNT, CLOUDFLARE_API_TOKEN, GITHUB_OUTPUT } = process.env;
  const config = JSON.parse(readFileSync('.wrangler.guarded-staging.generated.json','utf8'));
  const state = await admit(config, async () => {
    const response = await fetch('https://api.cloudflare.com/client/v4/accounts/' + ACCOUNT +
      '/workers/scripts/pino-core-staging/deployments?per_page=1', {
      headers: { Authorization: 'Bearer ' + CLOUDFLARE_API_TOKEN },
      redirect: 'error', signal: AbortSignal.timeout(5000)
    });
    if (!response.ok) throw Error('Core read failed');
    return response.json();
  }, (state, reason) => console.log(state, reason), delay, process.env.EXPECTED_CORE);
  appendFileSync(GITHUB_OUTPUT, 'state=' + state + '\n');
  if (state !== 'READY') process.exitCode = 1;
}
