import test from 'node:test';
import assert from 'node:assert/strict';
import {readFounderOnlyInventory,createFounderOnlyInventoryIO,FOUNDER_ONLY_INVENTORY_SQL} from './team-wave-founder-only-inventory.mjs';
const id=n=>'00000000-0000-7000-8000-'+String(n).padStart(12,'0');
const core={source:'a'.repeat(40),version:id(1),deployment:id(2)},databaseId=id(3);
function fixture(){
 const row={activeUsers:1,activeGlobalFounders:1,activePasswordCredentials:1,founderUserId:id(4),activeCenterCount:1,activeCenterId:id(5),termWeekCount:0};
 const version={id:core.version,annotations:{'workers/message':'PINO_GREENFIELD_OPEN:'+core.source+':manifest'},resources:{bindings:[{type:'d1',name:'DB',id:databaseId}]}};
 const deploy={deployments:[{id:core.deployment,versions:[{version_id:core.version,percentage:100}]}]},meta={changes:0,changed_db:false};
 const calls=[],flags={};
 const io={get:async p=>{calls.push(p);return p.endsWith('/deployments')?deploy:version;},
 query:async(p,b)=>{calls.push(p);assert.deepEqual(b,{sql:FOUNDER_ONLY_INVENTORY_SQL});assert.ok(p.endsWith('/'+databaseId+'/query'));if(flags.drift)deploy.deployments[0].id=id(99);return [{success:true,results:[row],meta}];}};
 return {row,version,deploy,meta,calls,flags,run:()=>readFounderOnlyInventory({core,databaseId,io})};
}
test('Founder-only inventory rechecks exact Core and D1 without touching credentials',async()=>{const f=fixture(),r=await f.run();assert.equal(r.activeUsers,1);assert.equal(r.termWeekCount,0);assert.equal(r.founderUserId,id(4));assert.equal(f.calls.length,5);assert.equal(r.readOnly,true);assert.ok(!/password_hash|password_salt|token_hash/i.test(FOUNDER_ONLY_INVENTORY_SQL));});
for(const [label,mutate] of [['another active user',f=>f.row.activeUsers=2],['no global Founder',f=>f.row.activeGlobalFounders=0],['no credential',f=>f.row.activePasswordCredentials=0],['another Center',f=>f.row.activeCenterCount=2],['real weeks added',f=>f.row.termWeekCount=1],['wrong D1',f=>f.version.resources.bindings[0].id=id(99)],['changed DB',f=>f.meta.changed_db=true],['postread deployment drift',f=>f.flags.drift=true]])test('inventory rejects '+label,async()=>{const f=fixture();mutate(f);await assert.rejects(f.run());});
test('provider adapter admits only exact read-only paths and SQL',async()=>{const requests=[];const io=createFounderOnlyInventoryIO({core,databaseId,token:'fixture-only',fetchImpl:async(u,o)=>{requests.push({u,method:o.method,body:o.body});return Response.json({success:true,result:[]});}});const p='/accounts/952c3c8a236f8e4cbcf6ee10b86ad70c/d1/database/'+databaseId+'/query';await assert.rejects(io.query(p,{sql:'DELETE FROM access_users'}));await assert.rejects(io.query(p.replace(databaseId,id(99)),{sql:FOUNDER_ONLY_INVENTORY_SQL}));await assert.rejects(io.get(p));assert.equal(requests.length,0);await io.query(p,{sql:FOUNDER_ONLY_INVENTORY_SQL});assert.equal(requests.length,1);assert.equal(requests[0].method,'POST');});
