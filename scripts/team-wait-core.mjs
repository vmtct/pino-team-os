import assert from 'node:assert/strict';
import {execFileSync} from 'node:child_process';
import {appendFileSync} from 'node:fs';
import {setTimeout as delay} from 'node:timers/promises';
import {pathToFileURL} from 'node:url';

export async function waitCore(sha,probe,sleep=delay,clock=()=>new Date().getUTCHours()){
  assert(/^[a-f0-9]{40}$/.test(sha));
  for(let i=0;i<7;i++){
    const hour=clock();
    assert(hour<10 || hour>=14,'Blackout');
    const {head,runs}=await probe();
    assert(head===sha && Array.isArray(runs),'Core main changed');
    const last=runs.filter(r=>r.head_sha===sha && r.head_branch==='main' &&
      ['workflow_run','workflow_dispatch','schedule'].includes(r.event)).sort((a,b)=>b.id-a.id)[0];
    if(last?.status==='completed'){
      assert(last.conclusion==='success' && Number.isSafeInteger(last.id),'Core CD not successful');
      return last.id;
    }
    assert(!last || ['queued','in_progress','pending','waiting','requested'].includes(last.status),'Unknown Core state');
    if(i<6)await sleep(30000);
  }
  return null;
}
if(process.argv[1] && import.meta.url===pathToFileURL(process.argv[1]).href){
  const sha=process.argv[2];
  const api=path=>JSON.parse(execFileSync('gh',['api','repos/vmtct/pino-core/'+path],{encoding:'utf8',timeout:15000,stdio:['ignore','pipe','ignore']}));
  const id=await waitCore(sha,async()=>({
    runs:api('actions/workflows/candidate-staging-deploy.yml/runs?head_sha='+sha+'&branch=main&per_page=20').workflow_runs,
    head:api('git/ref/heads/main').object.sha
  }));
  if(id===null){
    appendFileSync(process.env.GITHUB_OUTPUT,'state=WAITING_CORE\n');
    process.exitCode=1;
  }else console.log(id);
}
