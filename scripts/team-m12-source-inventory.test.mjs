import test from 'node:test';
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {buildSourceInventory,assertDraft,sourceRoutes} from './team-m12-source-inventory.mjs';
const teamRepo=process.env.M12_TEAM_REPO,coreRepo=process.env.M12_CORE_REPO;
const inputs={teamRepo,teamSource:'bc3c5aa0dbf58936b1ab04aebcf7e8ffe73ed88d',stagingSource:'cac3bda8a2648f4b5134c84241e0034ea5b1b9e2',coreRepo,coreSource:'fac68a9ac6c4f1d923ad36e8536aa3f9d678522b',servingCoreSource:'63eaab0c0c613908047c197d00ff9e6414d5ce5b'};
test('PAP-2724 exact candidate and staging source inventory; never hosted authority',()=>{
 const x=assertDraft(buildSourceInventory(inputs));
 assert.equal(x.team.tree,'7d506c9e5dea208d135fcc4f333ad031a359b35a');
 assert.equal(x.core.tree,'861bb50f1b5385da2658549da1801cfb7aecfbd6');
 assert.equal(x.configDraft.baseServices.length,9);assert.equal(x.configDraft.additionalServices.length,4);
 assert.equal(x.inventory.find(r=>r.path==='/ho/workforce/staff-links').sourceDisposition,'RETIRED_STANDALONE_LINK');
 assert.equal(x.inventory.find(r=>r.path==='/ho/system/tdd-reference').sourceDisposition,'STAGING_SYNTHETIC_REFERENCE');
 assert.equal(x.inventory.find(r=>r.path==='/bo/pinoria-avatars').sourceDisposition,'NATIVE_ACTION_PARITY_UNRESOLVED');
 assert.equal(x.inventory.filter(r=>r.surface==='ho'&&r.sourceDisposition==='NO_PRODUCTION_NAV_ADMISSION').length,18);
});
test('PAP-2724 reject old pilot, fabricated acceptance, missing and duplicated routes, activated flags',()=>{
 const original=buildSourceInventory(inputs);
 for(const mutate of [x=>x.scope='workforce-read-v1',x=>x.hostedAuthorized=true,x=>x.releaseAuthorized=true,x=>x.productionAcceptance=true,x=>x.inventory.pop(),x=>x.inventory[0]=x.inventory[1],x=>x.inventory[0].actualStagingAcceptance='PASS',x=>x.inventory[0].deploymentAdmission='READY',x=>x.configDraft.flags.HO_PRODUCTION_ADMISSION='enabled',x=>x.configDraft.sendable=true]){
   const x=structuredClone(original);mutate(x);assert.throws(()=>assertDraft(x));
 }
 assert.throws(()=>buildSourceInventory({...inputs,teamSource:'main'}));
 assert.throws(()=>buildSourceInventory({...inputs,teamSource:inputs.stagingSource}));
});
