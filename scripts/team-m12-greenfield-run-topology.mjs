
/** PAP-2724 materializes an exact run-owned draft from the verified native
 * synthetic seed. No admission, credentials, provider mutation or deployment.
 * Native protected review must bind the resulting plan digest before writes.
 */
import assert from 'node:assert/strict';
import {readFileSync} from 'node:fs';
import {createHash} from 'node:crypto';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
import {verifyGreenfieldSeedPackage} from './team-m12-greenfield-seed-import.mjs';
const h=b=>createHash('sha256').update(b).digest('hex');
const hash=x=>h(JSON.stringify(x));
const template=readFileSync(new URL('./fixtures/pap2724-greenfield-topology-draft.json',import.meta.url));
const draftSha256='6d7b2a29fdf6b83dbb08986a2b1223dd9a6f900a0645531685c5feee86f38b04';
const syntheticId=/^[a-f0-9]{8}-[a-f0-9]{4}-7[a-f0-9]{3}-[89ab][a-f0-9]{3}-[a-f0-9]{12}$/;
export function materializeM12RunTopology({runId,seedBytes,seedReceipt,migrations}){
 assert.match(runId,/^[1-9][0-9]{0,14}$/);assert.notEqual(runId,'1','native run ID required');
 assert.equal(h(template),draftSha256);
 const plan=JSON.parse(template);assert.equal(plan.runId,'1');assert.equal(plan.sourceReview,'PASS_SOURCE_ONLY');assert.equal(plan.sourceReviewRun,49093861994);
 exactResources(plan);
 const seed=verifyGreenfieldSeedPackage({seedBytes,seedReceipt,migrations});
 const founder=seed.identities.founder.userId;assert.match(founder,syntheticId);
 const names=Object.fromEntries(Object.entries(plan.resourceNames).map(([k,v])=>[k,v.replace(/^pino-qa-m12-1-/,'pino-qa-m12-'+runId+'-')]));
 assert.equal(new Set(Object.values(names)).size,7);
 const old=plan.resourceNames,rename=n=>{const k=Object.keys(old).find(k=>old[k]===n);assert.ok(k);return names[k]};
 plan.runId=runId;plan.resourceNames=names;plan.cleanupOrder=plan.cleanupOrder.map(rename);
 for(const k of ['core','team','caller'])plan.configs[k].name=names[k];
 for(const b of plan.configs.core.d1_databases){b.database_name=rename(b.database_name);assert.equal(b.database_id,null);}
 for(const b of plan.configs.core.r2_buckets)b.bucket_name=rename(b.bucket_name);
 for(const b of plan.configs.team.services)b.service=rename(b.service);
 for(const b of plan.configs.caller.services)b.service=rename(b.service);
 plan.configs.team.vars.HO_PRODUCTION_FOUNDER_USER_IDS=founder;
 exactResources(plan);
 assert.equal(plan.providerMutation,false);assert.equal(plan.hostedAuthorized,false);assert.equal(plan.releaseAuthorized,false);
 return {kind:'M12_RUN_OWNED_TOPOLOGY_DRAFT',plan,planSha256:hash(plan),seedSha256:seed.seedSha256,templateSha256:draftSha256,sourceReviewRun:49093861994,requiresNativePlanAdmission:true,hostedAuthorized:false,releaseAuthorized:false};
}
