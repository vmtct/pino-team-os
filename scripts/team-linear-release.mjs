// PAP-2922 Linear Controller: one explicitly selected Team batch on i5.
// node scripts/team-linear-release.mjs <sha> <CI id> <Core CD id> <prior Team CD id> <lease id> [--dispatch]
import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {readFileSync, mkdtempSync, rmSync, writeFileSync} from 'node:fs';
import {tmpdir} from 'node:os';
import {join} from 'node:path';
import {pathToFileURL} from 'node:url';
import {setTimeout as sleep} from 'node:timers/promises';

const team='vmtct/pino-team-os', core='vmtct/pino-core';
const pins=['CHECKLIST_M3_CORE_VERSION_ID','TOS_SHIFT_RUNTIME_CORE_VERSION_ID'];
const gh=(...args)=>execFileSync('gh',args,{encoding:'utf8',timeout:30000}).trim();
const api=(repo,path)=>JSON.parse(gh('api','repos/'+repo+'/'+path));
const last=(repo,id)=>api(repo,'actions/workflows/'+id+'/runs?branch=main&per_page=1').workflow_runs[0];

export function verify({sha,ciId,coreId,previous,lease},{main,ci,release,receipt,prior,secrets,current}){
  assert.ok(lease && current===lease,'Lease changed');
  assert.ok(main===sha && ci.head_sha===sha && String(ci.id)===ciId &&
    ci.head_branch==='main' && ci.path==='.github/workflows/pr-validation.yml' &&
    ['push','workflow_dispatch'].includes(ci.event) && ci.status==='completed' && ci.conclusion==='success','Team validation changed');
  assert.ok(String(prior.id)===previous && prior.status==='completed','Another Team release');
  assert.ok(String(release.id)===coreId && release.head_branch==='main' &&
    release.path==='.github/workflows/candidate-staging-deploy.yml' &&
    release.status==='completed' && release.conclusion==='success' &&
    receipt.kind==='CORE_STAGING_CD_PASS' && String(receipt.runId)===coreId &&
    receipt.sourceSha===release.head_sha && receipt.productionMutation===false &&
    receipt.trafficPercent===100 && /^[a-f0-9]{8}(-[a-f0-9]{4}){3}-[a-f0-9]{12}$/.test(receipt.activeVersionId),'Core proof changed');
  // Dates are readiness hints only. The guarded job checks actual secret values twice.
  return pins.every(name=>secrets.some(s=>s.name===name && Date.parse(s.updatedAt)>Date.parse(release.updated_at)));
}

export async function resume(check,send,pause=sleep){
  for(let attempt=0;attempt<4;attempt++){
    if(check()) return send();
    console.log('WAITING_CORE');
    if(attempt<3) await pause(10000);
  }
  throw Error('WAITING_CORE: independent pins required');
}

if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const [sha,ciId,coreId,previous,lease,mode]=process.argv.slice(2);
  assert.ok(/^[a-f0-9]{40}$/.test(sha) && [ciId,coreId,previous].every(x=>/^[1-9]\d+$/.test(x)));
  assert.ok(/^[A-Za-z0-9_-]{6,128}$/.test(lease||'') && (!mode || mode==='--dispatch'));
  const file='D:/tmp/PINO-team-main-staging.lease';
  const held=()=>readFileSync(file,'utf8').trim();
  assert.equal(held(),lease);
  const dir=mkdtempSync(join(tmpdir(),'team-core-'));
  try {
    gh('run','download',coreId,'-R',core,'-n','core-staging-cd-receipts','-D',dir);
    const receipt=JSON.parse(readFileSync(join(dir,'staging-release-receipt.json'),'utf8'));
    const check=()=>verify({sha,ciId,coreId,previous,lease},{
      receipt,secrets:JSON.parse(gh('secret','list','-R',team,'--json','name,updatedAt')),
      ci:api(team,'actions/runs/'+ciId),release:last(core,376009184),prior:last(team,376000977),
      main:api(team,'commits/main').sha,current:held()
    });
    await resume(check,()=>{
      if(!mode) return console.log('READY (dry run)');
      assert.equal(held(),lease);
      // Never blindly retry a timed-out dispatch. Reconcile the run and lease first.
      writeFileSync('D:/tmp/team-dispatch-'+previous+'-'+sha+'.json',JSON.stringify({lease,ciId,coreId}),{flag:'wx'});
      console.log(gh('workflow','run','376000977','-R',team,'--ref','main','-f','source_sha='+sha,
        '-f','validation_run_id='+ciId,'-f','expected_core='+receipt.activeVersionId));
    });
  } finally { rmSync(dir,{recursive:true,force:true}); }
}
