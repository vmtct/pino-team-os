// PAP-2724 source-only inventory. Not a provider adapter or release authority.
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {execFileSync} from 'node:child_process';
import {prepareM11ProductionConfig,M11_ADDITIONAL_CORE_BINDINGS} from './team-m11-production-config.mjs';
export const SCOPE='ho-bo-tos-mvp-v1';
const sha=/^[0-9a-f]{40}$/;
const digest=b=>createHash('sha256').update(b).digest('hex');
const git=(repo,...args)=>execFileSync('git',['-C',repo,...args],{encoding:'utf8',maxBuffer:8*1024*1024,windowsHide:true}).trimEnd();
function pin(repo,source){
 assert.match(source,sha);assert.equal(git(repo,'rev-parse',source+'^{commit}'),source);
 return {source,tree:git(repo,'rev-parse',source+'^{tree}')};
}
const read=(repo,source,path)=>git(repo,'show',source+':'+path);
function block(s,first,last){
 const a=s.indexOf(first),b=s.indexOf(last,a+first.length);
 assert.ok(a>=0&&b>a,'source inventory anchor drift');
 return s.slice(a+first.length,b);
}
function unique(xs){assert.ok(xs.length>0);assert.equal(new Set(xs).size,xs.length,'duplicate route');return xs}
export function sourceRoutes({ho,hoNav,bo,tos,boStage}){
 const h=Array.from(block(ho,'export const HO_PAGE_PATHS = {','} as const;').matchAll(/^\s*(\w+):\s*"([^"]+)",?\s*$/gm),m=>({module:m[1],path:m[2]}));
 const nav=block(hoNav,'readonly (',')[]{');
 const keys=Array.from(nav.matchAll(/"(\w+)"/g),m=>m[1]);unique(keys);
 const b=Array.from(block(bo,'export const M11_BO_SHELL_MODULES=[','] as const;').matchAll(/\["(\/bo[^"]*)","([^"]+)","([^"]+)"\]/g),m=>({path:m[1],label:m[2]}));
 const t=Array.from(block(tos,'export const TOS_VNEXT_DEFAULT_PATH = {','} as const').matchAll(/^\s*(?:"([^"]+)"|([\w-]+)):\s*"([^"]+)",?\s*$/gm),m=>({app:m[1]??m[2],path:m[3]}));
 assert.equal(h.length,33);assert.equal(keys.length,13);assert.equal(b.length,24);assert.equal(t.length,6);
 unique(h.map(x=>x.path));unique(b.map(x=>x.path));unique(t.map(x=>x.path));
 assert.deepEqual(t.map(x=>x.app).sort(),['classroom','reception','shift','shift-lead','station','training']);
 assert.ok(keys.every(k=>h.some(x=>x.module===k)));
 assert.ok(b.every(x=>x.path==='/bo'||boStage.includes('"'+x.path+'"')),'BO stage inventory drift');
 return {ho:h.map(x=>({...x,role:'Founder',method:'GET',sourceDisposition:keys.includes(x.module)?'NATIVE_NAV_CANDIDATE':x.module==='staffLinks'?'RETIRED_STANDALONE_LINK':x.module==='tddReference'?'STAGING_SYNTHETIC_REFERENCE':'NO_PRODUCTION_NAV_ADMISSION'})),bo:b.map(x=>({...x,role:'Manager',method:'GET',sourceDisposition:x.path==='/bo/pinoria-avatars'||x.path==='/bo/pinoria-wish-events'?'NATIVE_ACTION_PARITY_UNRESOLVED':x.path==='/bo'?'SHELL_ENTRY':'NATIVE_SOURCE_CANDIDATE'})),tos:t.map(x=>({...x,role:'Staff',method:'GET',sourceDisposition:'CANONICAL_APP_ENTRY_ACTION_PARITY_PENDING'}))};
}
export function buildSourceInventory({teamRepo,teamSource,stagingSource,coreRepo,coreSource,servingCoreSource}){
 const team=pin(teamRepo,teamSource),staging=pin(teamRepo,stagingSource),core=pin(coreRepo,coreSource),servingCore=pin(coreRepo,servingCoreSource);
 assert.notEqual(team.source,staging.source);
 const paths=['lib/ho-routes.ts','lib/ho-production-navigation.ts','lib/team-m11-shell-admission.ts','lib/tos-vnext-pathnames.ts','app/bo/architecture/bo-staging-route-policy.ts'];
 const data=Object.fromEntries(paths.map(p=>[p,read(teamRepo,team.source,p)]));
 const routes=sourceRoutes({ho:data[paths[0]],hoNav:data[paths[1]],bo:data[paths[2]],tos:data[paths[3]],boStage:data[paths[4]]});
 const sourcePage=(surface,row)=>surface==='tos'?'app/tos/[[...segments]]/page.tsx':'app'+row.path+'/page.tsx';
 const inventory=Object.entries(routes).flatMap(([surface,rows])=>rows.map(row=>{
   const page=sourcePage(surface,row);
   const candidateBlob=git(teamRepo,'rev-parse',team.source+':'+page);
   let stagingBlob=null;try{stagingBlob=git(teamRepo,'rev-parse',staging.source+':'+page)}catch{}
   assert.match(candidateBlob,sha);if(stagingBlob)assert.match(stagingBlob,sha);
   return {surface,...row,page,candidateBlob,stagingBlob,coreActionParity:'NOT_QUALIFIED',actualStagingAcceptance:'UNVERIFIED',deploymentAdmission:'NONE'};
 }));
 const baseText=read(teamRepo,team.source,'wrangler.jsonc');
 const base=JSON.parse(baseText.replace(/^\s*\/\/.*$/gm,''));
 const config=prepareM11ProductionConfig(base);
 assert.equal(config.scope,SCOPE);assert.equal(config.hostedAuthorized,false);assert.equal(config.sendable,false);
 const entrySource=read(coreRepo,core.source,'src/index.ts'),servingEntry=read(coreRepo,servingCore.source,'src/index.ts');
 for(const b of M11_ADDITIONAL_CORE_BINDINGS){
   assert.ok(entrySource.includes('export class '+b.entrypoint+' '));assert.ok(servingEntry.includes('export class '+b.entrypoint+' '));
 }
 const flags=Object.fromEntries(Object.entries(config.config.vars).filter(([k])=>/^(HO_PRODUCTION_|BO_PRODUCTION_|TEAM_M11_|TOS_PRODUCTION_)/.test(k)&&k!=='HO_PRODUCTION_FOUNDER_USER_IDS'));
 assert.ok(Object.values(flags).every(x=>x==='disabled'));
 return {kind:'M12_SOURCE_INVENTORY_DRAFT',schemaVersion:1,scope:SCOPE,team,staging,core,servingCore,
 sourceFiles:paths.map(path=>({path,blob:git(teamRepo,'rev-parse',team.source+':'+path)})),
 inventory,counts:{ho:routes.ho.length,hoNativeNav:routes.ho.filter(r=>r.sourceDisposition==='NATIVE_NAV_CANDIDATE').length,bo:routes.bo.length,tos:routes.tos.length},
 configDraft:{baseBlob:git(teamRepo,'rev-parse',team.source+':wrangler.jsonc'),digest:digest(JSON.stringify(config.config)),baseServices:base.services.map(({binding,service,entrypoint})=>({binding,service,entrypoint})),additionalServices:M11_ADDITIONAL_CORE_BINDINGS,flags,founderCohortEmpty:config.config.vars.HO_PRODUCTION_FOUNDER_USER_IDS==='',publicIngress:false,sendable:false},
 requiredEvidence:['exact hosted CI and immutable package','per-capability Staging runtime route/verb/action and domain acceptance','actual Core target/schema and entrypoint permission','actual provider binding/config and serving predecessor','private Founder HO, Manager BO and Staff TOS shell/auth evidence','negative anonymous, foreign Center, cross-surface and stale-session checks','no unsafe writes; locked actions with explicit reason','independent cleanup, recovery and rollback','exact native admission and separate Founder production approval'],
 hostedAuthorized:false,releaseAuthorized:false,productionAcceptance:false};
}
export function assertDraft(x){
 assert.equal(x.kind,'M12_SOURCE_INVENTORY_DRAFT');assert.equal(x.scope,SCOPE);assert.equal(x.schemaVersion,1);
 assert.equal(x.hostedAuthorized,false);assert.equal(x.releaseAuthorized,false);assert.equal(x.productionAcceptance,false);
 assert.equal(x.configDraft.sendable,false);assert.equal(x.configDraft.founderCohortEmpty,true);assert.ok(Object.values(x.configDraft.flags).every(v=>v==='disabled'));
 assert.deepEqual(x.counts,{ho:33,hoNativeNav:13,bo:24,tos:6});
 assert.equal(x.inventory.length,63);unique(x.inventory.map(r=>r.surface+':'+r.path));
 for(const row of x.inventory){assert.equal(row.deploymentAdmission,'NONE');assert.equal(row.coreActionParity,'NOT_QUALIFIED');assert.equal(row.actualStagingAcceptance,'UNVERIFIED');assert.match(row.candidateBlob,sha)}
 return x;
}
