import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync,mkdtempSync,existsSync,rmSync} from 'node:fs';
import {spawnSync} from 'node:child_process';
import {tmpdir} from 'node:os';
import {join,resolve} from 'node:path';
const operator=resolve('scripts/team-wave-protected-candidate.mjs');
test('operator refuses non-main and PR context before any provider call',()=>{
 const dir=mkdtempSync(join(tmpdir(),'pino-wave-negative-'));
 try{
  const out=join(dir,'receipt');
  for(const event of ['pull_request','workflow_dispatch','push']){
   const r=spawnSync(process.execPath,[operator,out],{env:{...process.env,GITHUB_REPOSITORY:'vmtct/pino-team-os',GITHUB_REF:'refs/heads/main',GITHUB_EVENT_NAME:event,GITHUB_RUN_ATTEMPT:'1'},encoding:'utf8'});
   assert.equal(r.status,1);assert.match(r.stderr,/TEAM_WAVE_CANDIDATE_HOLD/);assert.equal(existsSync(out),false);
  }
  const r=spawnSync(process.execPath,[operator,out],{env:{...process.env,GITHUB_REPOSITORY:'vmtct/pino-team-os',GITHUB_REF:'refs/heads/dev',GITHUB_EVENT_NAME:'issues',GITHUB_RUN_ATTEMPT:'1'},encoding:'utf8'});
  assert.equal(r.status,1);assert.match(r.stderr,/TEAM_WAVE_CANDIDATE_HOLD/);assert.equal(existsSync(out),false);
 }finally{rmSync(dir,{recursive:true,force:true});}
});
test('candidate-only operator has no promotion command and retains armed upload receipt',()=>{
 const body=readFileSync(operator,'utf8');
 assert.match(body,/'versions','upload'/);
 assert.doesNotMatch(body,/'versions','deploy'|method:\s*['"](?:POST|PUT|PATCH|DELETE)['"]/);
 assert.ok(body.indexOf("join(output,'upload-armed.json')")<body.indexOf("'--tag',tag"));
 assert.ok(body.indexOf("join(output,'uploaded-version.json')")<body.indexOf("const target=await get(team,'versions/'+version)"));
 assert.match(body,/releaseAuthorized:false/);
 const workflow=readFileSync('.github/workflows/team-wave-protected-candidate.yml','utf8');
 assert.match(workflow,/group: pino-team-production/);
 assert.match(workflow,/github\.event\.issue\.user\.login == 'vmtct'/);
 assert.match(workflow,/persist-credentials: false/);
 assert.match(workflow,/if: always\(\)/);
 assert.doesNotMatch(workflow,/pull_request:|workflow_dispatch:|versions deploy/);
});