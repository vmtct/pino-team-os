
/** PAP-2724: exact native synthetic seed import contract.
 * No CLI, live-data migration, arbitrary target SQL or credential issuance.
 * A protected runner supplies a native storage receipt, separate read/write
 * transports, exact migration application, and a native writer fence.
 */
import assert from 'node:assert/strict';
import {createHash} from 'node:crypto';
import {CORE_OPEN_PACKAGE_PINS as pins} from './team-m12-greenfield-core-open-package.mjs';
import {exactResources} from './team-m12-greenfield-lifecycle-simulation.mjs';
const sha=/^[a-f0-9]{64}$/;
const uuid=/^[a-f0-9]{8}-[a-f0-9]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[a-f0-9]{12}$/i;
const dbUuid=/^[a-f0-9]{8}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{4}-[a-f0-9]{12}$/i;
const h=b=>createHash('sha256').update(b).digest('hex'),hash=x=>h(JSON.stringify(x));
const roles=['founder','manager','staff'];
const tables=Object.freeze({centers:2,terms:2,term_weeks:2,workforce_staff_members:2,access_users:3,access_roles:3,access_permissions:221,access_role_permissions:3,access_role_assignments:3,access_bootstrap_state:1,access_staff_password_credentials:3,access_permission_registry_revisions:0});
const names=Object.keys(tables);
const schemas=Object.freeze({"centers":{"columns":["id","center_key","display_name","time_zone","status","created_at","updated_at"],"keys":["id"]},"terms":{"columns":["id","center_id","code","display_name","start_date","end_date","created_at","updated_at","ai_apply_attempt_id","scope_type"],"keys":["id"]},"term_weeks":{"columns":["id","term_id","code","ordinal","start_date","end_date","rhythm_key","created_at","updated_at","ai_apply_attempt_id"],"keys":["id"]},"workforce_staff_members":{"columns":["id","display_label","status","created_at","updated_at","email","employment_type","department","role_label","date_of_birth","gender","government_id","government_id_issue_date","government_id_issue_place","legal_address","start_date"],"keys":["id"]},"access_users":{"columns":["id","staff_member_id","status","created_at","updated_at","suspended_at","suspension_reason"],"keys":["id"]},"access_roles":{"columns":["id","role_key","display_name","role_type","status","description","created_at","updated_at","archived_at"],"keys":["id"]},"access_permissions":{"columns":["id","permission_key","domain","display_label","description","access_kind","surface_applicability","allowed_scopes_json","contextual_policy","created_at","updated_at"],"keys":["id"]},"access_role_permissions":{"columns":["role_id","permission_id","granted_at"],"keys":["role_id","permission_id"]},"access_role_assignments":{"columns":["id","user_id","role_id","scope_type","scope_id","effective_from","effective_until","status","created_at","created_by_user_id","removed_at","removed_by_user_id"],"keys":["id"]},"access_bootstrap_state":{"columns":["bootstrap_key","completed_at","founder_user_id","founder_role_id","normalized_email"],"keys":["bootstrap_key"]},"access_staff_password_credentials":{"columns":["user_id","login_identifier","password_hash","password_salt","kdf","iterations","pepper_version","failed_attempt_count","locked_until","configured_at","updated_at","version","password_change_required"],"keys":["user_id"]},"access_permission_registry_revisions":{"columns":["registry_revision","source_definition_count","previous_persisted_count","new_persisted_count","added_keys_json","reconciled_at","reconciled_request_id"],"keys":["registry_revision"]}});
const identifier=n=>{assert.match(n,/^[a-z_][a-z0-9_]*$/);return '"'+n+'"';};
const exact=(o,k)=>assert.deepEqual(Object.keys(o).sort(),[...k].sort());
const emails=roles.map(k=>'qa-pap2724-'+k+'@example.invalid');
function sortedRows(rows,keys){return [...rows].sort((a,b)=>{for(const k of keys){if(a[k]===b[k])continue;return a[k]<b[k]?-1:1;}return 0;});}
const canonicalRow=(row,cols)=>Object.fromEntries(cols.map(k=>[k,row[k]]));
const validScalar=v=>v===null||typeof v==='string'&&v.length<=16000&&!v.includes('\u0000')||typeof v==='number'&&Number.isSafeInteger(v);
export function verifyGreenfieldSeedPackage({seedBytes,seedReceipt,migrations}){
 assert.ok(Buffer.isBuffer(seedBytes));assert.ok(seedBytes.length<=1024*1024);
 assert.equal(h(seedBytes),seedReceipt.seedSha256);
 assert.equal(seedReceipt.status,'NATIVE_DISPOSABLE_SEED_REOPEN_PASS');assert.equal(seedReceipt.sourceMigrations,219);
 assert.equal(seedReceipt.syntheticUsers,3);assert.equal(seedReceipt.centers,2);assert.equal(seedReceipt.nativeLoginReopen,true);
 assert.equal(seedReceipt.roleAndCenterNegatives,true);assert.equal(seedReceipt.providerMutation,false);assert.equal(seedReceipt.productionAcceptance,false);
 const j=JSON.parse(seedBytes);exact(j,['kind','syntheticOnly','sourceTree','servingTree','sourceMigrations','identities','centerId','foreignCenterId','assignments','delta']);
 assert.equal(j.kind,'PAP2724_GREENFIELD_NATIVE_DISPOSABLE_COHORT_SEED_V1');assert.equal(j.syntheticOnly,true);
 assert.equal(j.sourceTree,pins.tree);assert.equal(j.servingTree,pins.tree);assert.equal(j.sourceMigrations,219);
 exact(j.identities,roles);exact(j.assignments,['manager','staff']);
 const ids=[];
 for(const r of roles){const x=j.identities[r];exact(x,['userId','staffMemberId','email']);assert.equal(x.email,'qa-pap2724-'+r+'@example.invalid');assert.match(x.userId,uuid);ids.push(x.userId);if(r==='founder')assert.equal(x.staffMemberId,null);else{assert.match(x.staffMemberId,uuid);ids.push(x.staffMemberId);}}
 for(const id of [j.centerId,j.foreignCenterId,j.assignments.manager,j.assignments.staff]){assert.match(id,uuid);ids.push(id);}
 assert.equal(new Set(ids).size,ids.length,'synthetic identity collision');
 assert.ok(Array.isArray(j.delta));assert.deepEqual(j.delta.map(t=>t.table),names);
 assert.deepEqual(seedReceipt.tableCounts,j.delta.map(t=>({table:t.table,inserted:t.rows.length,baselineCount:t.baselineCount})));
 const byName={};
 for(const t of j.delta){
  exact(t,['table','columns','keys','baselineCount','rows']);assert.equal(t.baselineCount,0);
  assert.ok(Array.isArray(t.columns)&&t.columns.length>0&&t.columns.length<=100);for(const c of t.columns)identifier(c);
  assert.equal(new Set(t.columns).size,t.columns.length);assert.ok(Array.isArray(t.keys)&&t.keys.length>0&&t.keys.every(k=>t.columns.includes(k)));
  assert.equal(new Set(t.keys).size,t.keys.length);assert.equal(t.rows.length,tables[t.table]);
  assert.deepEqual(t.columns,schemas[t.table].columns);assert.deepEqual(t.keys,schemas[t.table].keys);
  const unique=new Set();
  for(const row of t.rows){exact(row,t.columns);assert.ok(Object.values(row).every(validScalar));assert.ok(t.keys.every(k=>row[k]!==null));const k=JSON.stringify(t.keys.map(k=>row[k]));assert.ok(!unique.has(k));unique.add(k);
   // Native fixture permits only the three reserved synthetic email addresses.
   for(const [column,value] of Object.entries(row))if(typeof value==='string'&&/(email|login_identifier)$/i.test(column)&&value.includes('@'))assert.ok(emails.includes(value),'non-synthetic identity');
  }
  byName[t.table]=t;
 }
 const rows=k=>byName[k].rows;
 assert.deepEqual(rows('centers').map(r=>r.id).sort(),[j.centerId,j.foreignCenterId].sort());
 assert.deepEqual(rows('terms').map(r=>r.center_id).sort(),[j.centerId,j.foreignCenterId].sort());
 const terms=new Set(rows('terms').map(r=>r.id));assert.ok(rows('term_weeks').every(r=>terms.has(r.term_id)));
 assert.deepEqual(rows('workforce_staff_members').map(r=>r.id).sort(),[j.identities.manager.staffMemberId,j.identities.staff.staffMemberId].sort());
 assert.deepEqual(rows('access_users').map(r=>r.id).sort(),roles.map(k=>j.identities[k].userId).sort());
 for(const k of roles){const id=j.identities[k];const user=rows('access_users').find(r=>r.id===id.userId);assert.equal(user.staff_member_id,id.staffMemberId);assert.equal(user.status,'active');}
 assert.deepEqual(rows('access_staff_password_credentials').map(r=>r.login_identifier).sort(),[...emails].sort());
 const memberRows=rows('workforce_staff_members');
 for(const k of ['manager','staff']){
  const staff=memberRows.find(r=>r.id===j.identities[k].staffMemberId);assert.equal(staff.email,j.identities[k].email);assert.equal(staff.status,'active');
  assert.equal(staff.display_label,'Synthetic QA '+k);
  for(const field of ['date_of_birth','government_id','government_id_issue_date','government_id_issue_place','legal_address'])assert.equal(staff[field],null,'non-synthetic personal field');
 }
 const rolesByKey=Object.fromEntries(rows('access_roles').map(r=>[r.role_key,r]));
 exact(rolesByKey,['founder','qa-pap2724-manager','qa-pap2724-staff']);
 assert.equal(rolesByKey.founder.role_type,'system');
 for(const k of ['manager','staff'])assert.equal(rolesByKey['qa-pap2724-'+k].role_type,'custom');
 assert.ok(rows('access_roles').every(r=>r.status==='active'));
 const expectedGrants={'qa-pap2724-manager':['team.bo.access','workforce.plan.view'],'qa-pap2724-staff':['workforce.availability.submit']};
 const permissions=new Map(rows('access_permissions').map(r=>[r.id,r.permission_key]));
 assert.equal(permissions.size,221);assert.equal(new Set(permissions.values()).size,221);
 const grants=rows('access_role_permissions');
 for(const [k,expected] of Object.entries(expectedGrants))assert.deepEqual(grants.filter(r=>r.role_id===rolesByKey[k].id).map(r=>permissions.get(r.permission_id)).sort(),[...expected].sort());
 const founder=rows('access_role_assignments').find(r=>r.user_id===j.identities.founder.userId);
 assert.ok(founder);assert.equal(founder.role_id,rolesByKey.founder.id);assert.equal(founder.scope_type,'GLOBAL');assert.equal(founder.scope_id,null);
 assert.ok(rows('access_role_assignments').every(r=>r.status==='active'));
 for(const k of ['manager','staff']){const a=rows('access_role_assignments').find(r=>r.id===j.assignments[k]);assert.equal(a?.role_id,rolesByKey['qa-pap2724-'+k].id);}
 const boot=rows('access_bootstrap_state')[0];assert.equal(boot.founder_user_id,j.identities.founder.userId);assert.equal(boot.founder_role_id,rolesByKey.founder.id);assert.equal(boot.normalized_email,j.identities.founder.email);
 for(const k of roles){
  const c=rows('access_staff_password_credentials').find(r=>r.user_id===j.identities[k].userId);
  assert.equal(c?.login_identifier,j.identities[k].email);
  assert.equal(c.kdf,'PBKDF2_SHA256');assert.equal(c.iterations,100000);assert.equal(c.pepper_version,1);assert.equal(c.failed_attempt_count,0);assert.equal(c.locked_until,null);assert.equal(c.password_change_required,0);
  assert.ok(typeof c.password_hash==='string'&&c.password_hash.length>20&&c.password_hash.length<=256);
  assert.ok(typeof c.password_salt==='string'&&c.password_salt.length>10&&c.password_salt.length<=128);
 }
 for(const k of ['manager','staff']){const a=rows('access_role_assignments').find(r=>r.id===j.assignments[k]);assert.ok(a);assert.equal(a.user_id,j.identities[k].userId);assert.equal(a.scope_id,j.centerId);assert.equal(a.scope_type,'CENTER');}
 assert.equal(migrations.length,219);
 const manifest=migrations.map(x=>{assert.match(x.name,/^[a-zA-Z0-9_.-]+\.sql$/);assert.ok(Buffer.isBuffer(x.bytes));return {name:x.name,sha256:h(x.bytes)};});
 assert.equal(new Set(manifest.map(x=>x.name)).size,219);assert.deepEqual(manifest.map(x=>x.name),manifest.map(x=>x.name).sort());assert.equal(hash(manifest),pins.schemaSha256);
 const statements=j.delta.flatMap(t=>t.rows.map(r=>({table:t.table,sql:'INSERT INTO '+identifier(t.table)+'('+t.columns.map(identifier).join(',')+') VALUES('+t.columns.map(()=>'?').join(',')+')',params:t.columns.map(c=>r[c])})));
 const batches=[];for(let i=0;i<statements.length;i+=40)batches.push(statements.slice(i,i+40));
 return {kind:'M12_VERIFIED_SYNTHETIC_SEED_INPUT',seedSha256:seedReceipt.seedSha256,migrationDigest:pins.schemaSha256,manifest,identities:j.identities,centerId:j.centerId,foreignCenterId:j.foreignCenterId,assignments:j.assignments,tables:j.delta,batches,hostedAuthorized:false,releaseAuthorized:false};
}
export function createGreenfieldSeedImporter({plan,storage,seedBytes,seedReceipt,migrations,applyExactMigrations,queryRead,queryWrite,assertFence,record}){
 exactResources(plan);const planHash=hash(plan);
 for(const f of [storage?.observe,storage?.readAuthority,applyExactMigrations,queryRead,queryWrite,assertFence,record])assert.equal(typeof f,'function');
 assert.notEqual(queryRead,queryWrite);
 const seed=verifyGreenfieldSeedPackage({seedBytes,seedReceipt,migrations});
 let started=false;
 return async({database,runId,planHash:expectedPlanHash})=>{
  assert.equal(started,false,'one seed import attempt only');assert.equal(runId,plan.runId);assert.equal(expectedPlanHash,planHash);
  assert.equal(database.kind,'OWNED');assert.equal(database.name,plan.resourceNames.d1);assert.equal(database.type,'d1');assert.match(database.providerKey,dbUuid);assert.match(database.creationFingerprint,sha);
  const target=database.providerKey,identity=async purpose=>{
   await storage.readAuthority(purpose);await assertFence({runId,planHash,purpose:'D1_SEED_'+purpose,key:'d1'});
   const current=await storage.observe('d1');assert.equal(current.kind,'OWNED');assert.equal(current.name,database.name);assert.equal(current.providerKey,target);assert.equal(current.creationFingerprint,database.creationFingerprint);
  };
  const journal=(stage,extra={})=>record({kind:'M12_PRIVATE_SEED_JOURNAL',runId,planHash,databaseId:target,seedSha256:seed.seedSha256,stage,...extra,releaseAuthorized:false});
  const read=async(sql,params=[])=>{await identity('READ');const x=await queryRead({databaseId:target,sql,params});assert.ok(Array.isArray(x));return x;};
  await identity('CREATE');await identity('CLEANUP');
  const existing=await read("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%' AND name NOT LIKE '_cf_%' ORDER BY name");
  assert.deepEqual(existing,[],'disposable database not fresh');
  await journal('MIGRATIONS_ARMED',{count:219,schemaSha256:seed.migrationDigest});started=true;
  const migrated=await applyExactMigrations({databaseId:target,databaseName:database.name,migrations:migrations.map(x=>({name:x.name,bytes:Buffer.from(x.bytes)})),manifest:structuredClone(seed.manifest)});
  assert.equal(migrated.databaseId,target);assert.deepEqual(migrated.appliedNames,seed.manifest.map(x=>x.name));assert.equal(migrated.schemaSha256,seed.migrationDigest);assert.equal(migrated.exactReadback,true);
  await journal('MIGRATIONS_VERIFIED',{count:219});
  const readTable=async t=>{
   const schema=await read('PRAGMA table_info('+identifier(t.table)+')');
   assert.deepEqual(schema.map(x=>x.name),t.columns);
   assert.deepEqual(schema.filter(x=>x.pk>0).sort((a,b)=>a.pk-b.pk).map(x=>x.name),t.keys);
   const data=await read('SELECT '+t.columns.map(identifier).join(',')+' FROM '+identifier(t.table)+' ORDER BY '+t.keys.map(identifier).join(','));
   for(const row of data)exact(row,t.columns);
   return sortedRows(data.map(row=>canonicalRow(row,t.columns)),t.keys);
  };
  for(const t of seed.tables)assert.deepEqual(await readTable(t),[],'seed baseline not empty: '+t.table);
  for(const [i,b] of seed.batches.entries()){
   await identity('CREATE');await identity('CLEANUP');
   await journal('SEED_BATCH_ARMED',{ordinal:i+1,rows:b.length,statementDigest:hash(b)});
   const receipt=await queryWrite({databaseId:target,batch:b.map(x=>({sql:x.sql,params:x.params}))});
   assert.ok(Array.isArray(receipt));assert.equal(receipt.length,b.length);assert.ok(receipt.every(x=>x.success===true&&x.meta?.changes===1),'insert outcome not exact');
   await journal('SEED_BATCH_OBSERVED',{ordinal:i+1,rows:b.length});
  }
  for(const t of seed.tables)assert.deepEqual(await readTable(t),sortedRows(t.rows.map(row=>canonicalRow(row,t.columns)),t.keys),'seed readback drift: '+t.table);
  await journal('SEED_VERIFIED',{tables:12,rows:seed.tables.reduce((n,t)=>n+t.rows.length,0)});
  return {kind:'M12_EXACT_SYNTHETIC_SEED_READBACK',databaseId:target,seedSha256:seed.seedSha256,migrations:219,identities:3,centers:2,exactReadback:true,syntheticOnly:true,liveData:false,cohort:{identities:seed.identities,centerId:seed.centerId,foreignCenterId:seed.foreignCenterId,assignments:seed.assignments},releaseAuthorized:false};
 };
}
