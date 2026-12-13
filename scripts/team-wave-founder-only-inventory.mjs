/** PAP-2606: read-only exact live Greenfield identity/Center inventory.
 * Uses only aggregate counts and IDs in protected process memory. No password,
 * hash, cookie, token, session or account mutation. A changed inventory fails
 * closed rather than provisioning a test account or inventing a Term week. */
import assert from 'node:assert/strict';
import {readSanitizedProviderEnvelope} from './team-wave-rehearsal-diagnostics.mjs';
import {assertServingPin} from './team-wave-protected-candidate-authority.mjs';
const account='952c3c8a236f8e4cbcf6ee10b86ad70c';
const base='/accounts/'+account,corePath=base+'/workers/scripts/pino-core';
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const sha=/^[0-9a-f]{40}$/;
export const FOUNDER_ONLY_INVENTORY_SQL=`WITH active_founders AS (
 SELECT DISTINCT u.id FROM access_users u
 JOIN access_role_assignments a ON a.user_id=u.id
 JOIN access_roles r ON r.id=a.role_id
 WHERE u.status='active' AND a.status='active' AND a.scope_type='GLOBAL'
 AND r.role_key='founder' AND r.status='active'
 AND a.effective_from<=strftime('%Y-%m-%dT%H:%M:%fZ','now')
 AND (a.effective_until IS NULL OR a.effective_until>strftime('%Y-%m-%dT%H:%M:%fZ','now'))
)
SELECT (SELECT COUNT(*) FROM access_users WHERE status='active') AS activeUsers,
 (SELECT COUNT(*) FROM active_founders) AS activeGlobalFounders,
 (SELECT MIN(id) FROM active_founders) AS founderUserId,
 (SELECT COUNT(*) FROM access_staff_password_credentials c JOIN access_users u ON u.id=c.user_id WHERE u.status='active') AS activePasswordCredentials,
 (SELECT COUNT(*) FROM centers WHERE status='active') AS activeCenterCount,
 (SELECT MIN(id) FROM centers WHERE status='active') AS activeCenterId,
 (SELECT COUNT(*) FROM term_weeks) AS termWeekCount`;
export async function readFounderOnlyInventory({core,databaseId,io}){
 assert.match(core.source,sha);assert.match(core.version,uuid);assert.match(core.deployment,uuid);assert.match(databaseId,uuid);
 assert.equal(typeof io?.get,'function');assert.equal(typeof io?.query,'function');
 const verify=async()=>{
  assertServingPin(await io.get(corePath+'/deployments'),core);
  const v=await io.get(corePath+'/versions/'+core.version);
  assert.equal(v.id,core.version);
  assert.ok(v.annotations?.['workers/message']?.startsWith('PINO_GREENFIELD_OPEN:'+core.source+':'),'exact Greenfield Core source');
  const bindings=v.resources?.bindings?.filter(b=>['d1','d1_database'].includes(b.type));
  assert.equal(bindings?.length,1);assert.equal(bindings[0].name,'DB');assert.equal(bindings[0].id??bindings[0].database_id,databaseId,'live D1 drift');
 };
 await verify();
 const out=await io.query(base+'/d1/database/'+databaseId+'/query',{sql:FOUNDER_ONLY_INVENTORY_SQL});
 assert.ok(Array.isArray(out)&&out.length===1&&out[0].success===true);
 assert.equal(out[0].meta?.changes,0);assert.equal(out[0].meta?.changed_db,false);
 assert.equal(out[0].results?.length,1);
 const r=out[0].results[0];
 assert.equal(r.activeUsers,1,'unexpected active users');assert.equal(r.activeGlobalFounders,1);assert.equal(r.activePasswordCredentials,1);
 assert.match(r.founderUserId,uuid);assert.equal(r.activeCenterCount,1);assert.match(r.activeCenterId,uuid);assert.equal(r.termWeekCount,0);
 await verify();
 return {kind:'GREENFIELD_FOUNDER_ONLY_INVENTORY',readOnly:true,core:structuredClone(core),databaseId,
  activeUsers:r.activeUsers,activeGlobalFounders:r.activeGlobalFounders,activePasswordCredentials:r.activePasswordCredentials,
  founderUserId:r.founderUserId,activeCenterIds:[r.activeCenterId],termWeekCount:r.termWeekCount};
}
/** Actual protected HTTP adapter, restricted to this exact read-only observation.
 * Credential custody and active rehearsal admission are the caller's responsibility;
 * this function neither reads local credential stores nor accepts arbitrary SQL. */
export function takeFounderOnlyD1ReadToken(env,workerToken){
 const value=env.PINO_GREENFIELD_D1_READ_TOKEN;
 delete env.PINO_GREENFIELD_D1_READ_TOKEN;
 assert.ok(typeof value==='string'&&value.trim().length>0&&value!==workerToken,'distinct protected D1 read credential required');
 return value;
}
export function createFounderOnlyInventoryIO({core,databaseId,token,d1ReadToken,fetchImpl=fetch}){
 assert.match(core.version,uuid);assert.match(databaseId,uuid);
 assert.ok(typeof token==='string'&&token.length>0,'missing protected provider credential');
 assert.ok(typeof d1ReadToken==='string'&&d1ReadToken.trim().length>0&&d1ReadToken!==token,'distinct protected D1 read credential required');
 const getPaths=new Set([corePath+'/deployments',corePath+'/versions/'+core.version]);
 const queryPath=base+'/d1/database/'+databaseId+'/query';
 async function request(path,method,body){
  const endpoint=path===queryPath?'D1_INVENTORY':path.endsWith('/deployments')?'CORE_DEPLOYMENTS':'CORE_VERSION';
  const j=await readSanitizedProviderEnvelope(endpoint,()=>fetchImpl('https://api.cloudflare.com/client/v4'+path,{method,redirect:'error',headers:{Authorization:'Bearer '+(path===queryPath?d1ReadToken:token),...(body?{'Content-Type':'application/json'}:{})},...(body?{body:JSON.stringify(body)}:{}),signal:AbortSignal.timeout(20000)}));return j.result;
 }
 return {get:async path=>{assert.ok(getPaths.has(path),'unexpected inventory GET path');return request(path,'GET');},
  query:async(path,body)=>{assert.equal(path,queryPath);assert.deepEqual(body,{sql:FOUNDER_ONLY_INVENTORY_SQL});return request(path,'POST',body);}};
}
