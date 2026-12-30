import assert from 'node:assert/strict';
export const shiftLeadFlag='TOS_SHIFT_LEAD_WORKSPACE_ADMISSION',shiftLeadPin='TOS_SHIFT_LEAD_CORE_VERSION_ID';
const uuid=/^[0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}$/;
function fence(c){
 assert.ok(c?.name==='pino-team-os-staging'&&c.main==='worker.team-staging.mjs'&&c.keep_vars===false&&c.preview_urls===false&&c.vars?.APP_ENV==='staging'&&c.vars.BO_UI_ONLY==='enabled','Shift lead requires guarded Team Staging');
 assert.ok(Array.isArray(c.services)&&c.services.every(s=>s.service==='pino-core-staging'));
 assert.deepEqual(c.services.filter(s=>s.binding==='PINO_WORKFORCE_CORE'),[{binding:'PINO_WORKFORCE_CORE',service:'pino-core-staging',entrypoint:'WorkforceControlPlane'}]);
}
export function shiftLeadSupplierPin(c){
 const v=c.vars;
 if(!Object.hasOwn(v,shiftLeadFlag)){assert.ok(!Object.hasOwn(v,shiftLeadPin));return '';}
 fence(c);assert.equal(v[shiftLeadFlag],'enabled');
 assert.ok(typeof v[shiftLeadPin]==='string'&&uuid.test(v[shiftLeadPin]));
 return v[shiftLeadPin];
}
export function resolveShiftLeadBindings(c,inputs){
 fence(c);assert.ok(!Object.hasOwn(c.vars,shiftLeadFlag)&&!Object.hasOwn(c.vars,shiftLeadPin));
 const flag=inputs[shiftLeadFlag]??'',pin=inputs[shiftLeadPin]??'';
 if(flag===''){assert.equal(pin,'');return c;}
 const candidate={...c,vars:{...c.vars,[shiftLeadFlag]:flag,[shiftLeadPin]:pin}};
 shiftLeadSupplierPin(candidate);return candidate;
}
export function assertShiftLeadSupplierVersion(c,version){const pin=shiftLeadSupplierPin(c);if(pin)assert.equal(pin,version,'Shift lead supplier changed');}
export function verifyShiftLeadDeployment(c,response){
 const pin=shiftLeadSupplierPin(c),b=response?.result?.resources?.bindings;
 assert.ok(response?.success===true&&Array.isArray(b));
 const actual=name=>b.filter(x=>x.name===name);
 for(const [key,value] of [[shiftLeadFlag,'enabled'],[shiftLeadPin,pin]]){
  if(!pin)assert.equal(actual(key).length,0);
  else {assert.equal(actual(key).length,1);assert.equal(actual(key)[0].type,'plain_text');assert.equal(actual(key)[0].text,value);}
 }
}
