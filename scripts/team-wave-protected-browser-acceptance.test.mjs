import test from 'node:test';
import assert from 'node:assert/strict';
import {browserReadPolicy,runGuardedBoBrowserAcceptance} from './team-wave-protected-browser-acceptance.mjs';
const uid=n=>'00000000-0000-4000-8000-'+String(n).padStart(12,'0');
function fixture(){
 const identity={email:'manager@example.invalid',userId:uid(1),staffMemberId:uid(2)},centerId=uid(3),termWeekId=uid(4);
 const calls=[],flags={},state={url:'',closed:false};
 const response=(data,status=200)=>({status:()=>status,json:async()=>({data})});
 const locator=selector=>({first:()=>locator(selector),filter:()=>locator(selector),count:async()=>flags.realRows?1:0,waitFor:async()=>{calls.push('wait:'+selector);if(flags.empty&&selector.includes('tr[data-open]'))throw Error('empty fixture');if(flags.noDetail&&selector.includes('="detail"'))throw Error('missing detail');},press:async k=>{calls.push('press:'+k);},click:async()=>{calls.push('click:'+selector);}});
 const page={
  setDefaultTimeout(){},on(){},route:async(pattern,handler)=>{state.route=handler;},
  goto:async u=>{state.url=u;calls.push('goto:'+new URL(u).pathname);if(u.endsWith('/status'))return response({authenticated:true,...identity,...(flags.wrongIdentity?{userId:uid(99)}:{})});return response({});},
  url:()=>state.url,
  evaluate:async(fn,arg)=>arg?{status:200,...identity,surface:'BO',entitled:true,workforceRead:!flags.noPermission}:!flags.overflow,
  waitForResponse:async(predicate)=>{
   const r={...response(flags.greenfield?{termWeeks:flags.realWeeks?[{id:termWeekId}]:[]}:{centerId:flags.foreign?uid(99):centerId,termWeekId,availability:[],assignments:[]},flags.weekly403?403:200),url:()=> 'https://bo.pinohouse.art/api/bo/workforce/planning/'+(flags.greenfield?'global-weeks?centerId='+centerId:'weekly?centerId='+centerId+'&termWeekId='+termWeekId),request:()=>({method:()=> 'GET'})};
   assert.ok(predicate(r));return r;
  },
  locator,
  close:async()=>{state.closed=!flags.noClose;},isClosed:()=>state.closed
 };
 const context={newPage:async()=>page,serviceWorkers:()=>flags.worker?[{}]:[]};
 return {identity,centerId,termWeekId,flags,state,calls,run:()=>runGuardedBoBrowserAcceptance({context,identity,centerId,termWeekId:flags.greenfield?null:termWeekId,role:flags.greenfield?'founder':'manager',...(flags.greenfield?{identityPolicy:'GREENFIELD_FOUNDER_ONLY'}:{})})};
}
test('browser route policy permits only canonical read traffic and narrow static hosts',()=>{
 for(const [u,m,t] of [['https://bo.pinohouse.art/api/bo/context','GET','fetch'],['https://bo.pinohouse.art/bo/workforce-availability','HEAD','document'],['https://assets.pinohouse.art/icon.png','GET','image']])assert.equal(browserReadPolicy(u,m,t),'allow');
 for(const [u,m,t] of [['https://bo.pinohouse.art/api/bo/workforce/planning/assignment','POST','fetch'],['https://bo.pinohouse.art/api/staff-auth/logout','POST','fetch'],['https://bo.staging.pinohouse.art/api/bo/context','GET','fetch'],['https://assets.pinohouse.art/x','GET','fetch'],['https://other.invalid/a.png','GET','image']])assert.equal(browserReadPolicy(u,m,t),'deny');
});
test('protected browser runner observes exact role, Center/week, TDD for both routes; closes its page',async()=>{
 const f=fixture(),r=await f.run();assert.equal(r.status,'BROWSER_READ_ACCEPTANCE_PASS');assert.equal(r.modules.length,2);assert.ok(r.modules.every(m=>m.back==='PASS'&&m.weeklyRead===200));assert.equal(r.productionAcceptance,false);assert.equal(f.state.closed,true);assert.equal(f.calls.filter(x=>x==='click:#full-detail').length,2);assert.equal(f.calls.filter(x=>x==='click:#back-to-list').length,2);assert.ok(!JSON.stringify(r).includes('example.invalid'));
});
for(const flag of ['wrongIdentity','noPermission','foreign','weekly403','empty','noDetail','overflow'])test('browser reader refuses '+flag+' and closes owned page',async()=>{const f=fixture();f.flags[flag]=true;await assert.rejects(f.run(),/BROWSER_ACCEPTANCE_HOLD/);assert.equal(f.state.closed,true);});
test('browser cleanup cannot be assumed',async()=>{const f=fixture();f.flags.noClose=true;await assert.rejects(f.run(),/cleanup unverified/);});
test('browser context with service worker cannot be admitted',async()=>{const f=fixture();f.flags.worker=true;await assert.rejects(f.run(),/admitted browser context/);assert.equal(f.calls.length,0);});

import {GREENFIELD_POLICY} from './team-wave-greenfield-evidence.mjs';
test('Greenfield Founder sees real empty table on both routes, no fake rows or TDD claim',async()=>{const f=fixture();f.flags.greenfield=true;const r=await f.run();assert.equal(r.founderEmptyStateBrowserAcceptance,true);assert.ok(r.modules.every(m=>m.emptyState==='PASS'&&m.drawer==='NOT_APPLICABLE_NO_RECORD'&&m.weeklyRead==='NOT_APPLICABLE_NO_TERM_WEEK'));assert.equal(f.calls.filter(x=>x.startsWith('click:')).length,0);assert.equal(f.state.closed,true);});
test('Greenfield browser refuses unexpected weeks or rows',async()=>{for(const flag of ['realWeeks','realRows']){const f=fixture();f.flags.greenfield=true;f.flags[flag]=true;await assert.rejects(f.run(),/BROWSER_ACCEPTANCE_HOLD/);assert.equal(f.state.closed,true);}});
