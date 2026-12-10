/** PAP-2657: complete read-only legacy recovery input census.
 * Keep existing shell arm/terminal predicates; fetch each issue once.
 * Never retain raw bodies in an artifact or diagnostic. */
import {execFile} from 'node:child_process';
import {promisify} from 'node:util';
import {pathToFileURL} from 'node:url';
const repo='vmtct/pino-team-os',base='/repos/'+repo,limit=64*1024*1024;
const names=new Set(['team-runtime-production-release.yml','access-sync-worker-secret.yml','bo-manager-access-reconcile.yml','tos-google-idp-reconcile.yml','tos-canonical-external-eval.yml','team-access-perimeter-retire.yml']);
const reasons=new Set(['INVALID_SPEC','RUN_PAGES','COMMENT_PAGES','RUN_IDENTITY','READ_DEADLINE','READ_HTTP','READ_TRANSPORT','INVALID_JSON','SNAPSHOT_SIZE']);
export class CensusReadError extends Error{
 constructor(reason,httpStatus=null){super('TEAM_RECOVERY_CENSUS_HOLD');if(!reasons.has(reason))throw Error('invalid census reason');this.reason=reason;this.httpStatus=Number.isInteger(httpStatus)&&httpStatus>=100&&httpStatus<=599?httpStatus:null;}
}
const check=(ok,reason)=>{if(!ok)throw new CensusReadError(reason);};
const id=n=>Number.isSafeInteger(n)&&n>0;
const esc=s=>s.replace(/[.*+?^$(){}|[\]\\]/g,'\\$&');
export function parseLegacyRecoverySpecs(values){
 check(Array.isArray(values)&&values.length===names.size,'INVALID_SPEC');const seen=new Set();
 return values.map(v=>{
  check(typeof v==='string','INVALID_SPEC');const [workflow,prefix,marker,terminal,...extra]=v.split('|');
  check(names.has(workflow)&&!seen.has(workflow)&&/^[A-Za-z ]+ #$/.test(prefix??'')&&/^[A-Z_]+$/.test(marker??'')&&/^[A-Z_]+$/.test(terminal??'')&&!extra.length,'INVALID_SPEC');
  seen.add(workflow);return {workflow,prefix,marker,terminal};
 });
}
function runsChecked(pages){
 check(Array.isArray(pages)&&pages.length>0,'RUN_PAGES');const total=pages[0]?.total_count,seen=new Set();
 check(Number.isSafeInteger(total)&&total>=0&&total<1000,'RUN_PAGES');
 const out=pages.map((p,i)=>{
  check(p?.total_count===total&&Array.isArray(p.workflow_runs)&&p.workflow_runs.length<=100&&(i===pages.length-1||p.workflow_runs.length===100),'RUN_PAGES');
  return {total_count:total,workflow_runs:p.workflow_runs.map(r=>{
   check(id(r?.id)&&!seen.has(r.id)&&typeof r.display_title==='string'&&r.status==='completed'&&r.event==='issues'&&typeof r.conclusion==='string'&&r.conclusion.length>0&&(r.run_attempt==null||Number.isSafeInteger(r.run_attempt)&&r.run_attempt>0),'RUN_IDENTITY');
   seen.add(r.id);return {id:r.id,run_attempt:r.run_attempt??1,conclusion:r.conclusion,display_title:r.display_title};
  })};
 });check(seen.size===total,'RUN_PAGES');return out;
}
function commentsChecked(pages){
 check(Array.isArray(pages)&&pages.length>0,'COMMENT_PAGES');const seen=new Set();
 return pages.map((p,i)=>{
  check(Array.isArray(p)&&p.length<=100&&(i===pages.length-1||p.length===100),'COMMENT_PAGES');const result=[];
  for(const c of p){
   check(id(c?.id)&&!seen.has(c.id),'COMMENT_PAGES');seen.add(c.id);
   if(c.user?.login==='github-actions[bot]'){
    check(c.body==null||typeof c.body==='string','COMMENT_PAGES');
    result.push({id:c.id,user:{login:'github-actions[bot]'},body:c.body??''});
   }
  }return result;
 });
}
async function boundedMap(items,concurrency,fn){
 const output=new Array(items.length);let next=0,failed;
 await Promise.all(Array.from({length:Math.min(concurrency,items.length)},async()=>{
  while(!failed&&next<items.length){const i=next++;try{output[i]=await fn(items[i]);}catch(e){failed??=e;}}
 }));if(failed)throw failed;return output;
}
export async function collectLegacyRecoverySnapshot({specs,readPages,concurrency=3}){
 check(Number.isInteger(concurrency)&&concurrency>=1&&concurrency<=3&&typeof readPages==='function','INVALID_SPEC');
 const runs=await boundedMap(parseLegacyRecoverySpecs(specs),concurrency,async spec=>({spec,pages:runsChecked(await readPages(base+'/actions/workflows/'+spec.workflow+'/runs?event=issues&status=completed&per_page=100'))}));
 const issues=new Set();
 for(const {spec,pages} of runs){
  const identity=new RegExp('^'+esc(spec.prefix)+'([1-9][0-9]*) @ [0-9a-f]{40}$');
  for(const r of pages.flatMap(p=>p.workflow_runs)){
   if(!r.display_title.startsWith(spec.prefix)||r.conclusion==='success'&&r.run_attempt===1)continue;
   const m=identity.exec(r.display_title);check(m,'RUN_IDENTITY');issues.add(m[1]);
  }
 }
 const comments=await boundedMap([...issues],concurrency,async issue=>({issue,pages:commentsChecked(await readPages(base+'/issues/'+issue+'/comments?per_page=100'))}));
 return {runs,comments};
}
export function encodeLegacyRecoverySnapshot(snapshot){
 const body=[...snapshot.runs.map(x=>'runs\t'+x.spec.workflow+'\t'+JSON.stringify(x.pages)),...snapshot.comments.map(x=>'comments\t'+x.issue+'\t'+JSON.stringify(x.pages))].join('\n')+'\n';
 check(Buffer.byteLength(body)<=limit,'SNAPSHOT_SIZE');return body;
}
export function createLegacyRecoveryReader({env=process.env,exec=promisify(execFile),now=Date.now,wait=ms=>new Promise(r=>setTimeout(r,ms))}={}){
 const start=now(),safeEnv={...env};
 for(const k of Object.keys(safeEnv))if(/TOKEN|SECRET|PASSWORD|CREDENTIAL|API_KEY|^(CF_|CLOUDFLARE_)/i.test(k))delete safeEnv[k];
 if(env.GH_TOKEN)safeEnv.GH_TOKEN=env.GH_TOKEN;safeEnv.GH_PROMPT_DISABLED='1';
 const wPattern=new RegExp('^'+esc(base)+'/actions/workflows/([a-z0-9-]+\\.yml)/runs\\?event=issues&status=completed&per_page=100$');
 const cPattern=new RegExp('^'+esc(base)+'/issues/[1-9][0-9]*/comments\\?per_page=100$');
 return async path=>{
  const w=wPattern.exec(path);check(w&&names.has(w[1])||cPattern.test(path),'INVALID_SPEC');
  for(let attempt=0;attempt<2;attempt++){
   const remaining=145000-(now()-start);check(remaining>0,'READ_DEADLINE');let response;
   try{response=await exec('gh',['api','--method','GET','--paginate','--slurp',path],{env:safeEnv,encoding:'utf8',maxBuffer:limit,timeout:Math.min(30000,remaining),windowsHide:true});}
   catch(e){
    const m=String(e?.stderr??'').match(/\(HTTP ([1-5][0-9]{2})\)|\bHTTP ([1-5][0-9]{2})\b/),status=m?Number(m[1]??m[2]):null;
    if(attempt===0&&[502,503,504].includes(status)&&145000-(now()-start)>2000){await wait(1000);continue;}
    throw new CensusReadError(status?'READ_HTTP':e?.killed?'READ_DEADLINE':'READ_TRANSPORT',status);
   }
   try{return JSON.parse(response.stdout);}catch{throw new CensusReadError('INVALID_JSON');}
  }throw new CensusReadError('READ_TRANSPORT');
 };
}
export function safeCensusMarker(error){
 const e=error instanceof CensusReadError?error:new CensusReadError('READ_TRANSPORT');
 return 'TEAM_RECOVERY_CENSUS_HOLD:'+e.reason+(e.httpStatus===null?'':':'+e.httpStatus);
}
export function parseCensusFailureMarker(stderr){
 const m=/^TEAM_RECOVERY_CENSUS_HOLD:([A-Z_]+)(?::([1-5][0-9]{2}))?$/.exec(String(stderr??'').trim());
 if(!m||!reasons.has(m[1])||(m[1]==='READ_HTTP')!==Boolean(m[2]))return null;
 return new CensusReadError(m[1],m[2]?Number(m[2]):null);
}
if(process.argv[1]&&import.meta.url===pathToFileURL(process.argv[1]).href){
 try{
  check(process.argv[2]==='--capture'&&!process.stdout.isTTY&&(process.env.GITHUB_REPOSITORY??repo)===repo,'INVALID_SPEC');
  const snapshot=await collectLegacyRecoverySnapshot({specs:process.argv.slice(3),readPages:createLegacyRecoveryReader()});
  // Internal pipe consumed by the canonical shell with xtrace disabled.
  process.stdout.write(encodeLegacyRecoverySnapshot(snapshot));
 }catch(e){console.error(safeCensusMarker(e));process.exitCode=2;}
}
