import {verifyStaffRecoveryMail} from "./pap2931-staff-recovery-binding.mjs";
/** PAP-1568: guarded Staging composition only; no write to provider, ACL or DB.
 * Caller must prove current Core CI/CD, migration, identities and QA before activation. */
import assert from "node:assert/strict";
export const guestMode="TOS_GUEST_HOUSE_MODE",guestSupplierPin="TOS_GUEST_HOUSE_CORE_VERSION_ID";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/;
const db="a1eb92f1-66b8-4f03-a01b-73dfec1480f4";
const services=[{binding:"PINO_TOS_LEARNING_CORE",service:"pino-core-staging",entrypoint:"TosLearningControlPlane"},{binding:"PINO_STAFF_PASSWORD_CORE",service:"pino-core-staging",entrypoint:"StaffPasswordControlPlane"}];
function fence(c){
 assert.ok(c?.name==="pino-team-os-staging"&&c.main==="worker.team-staging.mjs"&&c.keep_vars===false&&c.preview_urls===false&&c.vars?.APP_ENV==="staging"&&c.vars.BO_UI_ONLY==="enabled","Guest requires guarded Team Staging");
 assert.ok(Array.isArray(c.services)&&c.services.every(s=>typeof s?.binding==="string"&&s.service==="pino-core-staging"&&typeof s.entrypoint==="string")&&new Set(c.services.map(s=>s.binding)).size===c.services.length,"Guest requires unique private Staging services");
 for(const s of services)assert.deepEqual(c.services.filter(x=>x.binding===s.binding),[s]);
 assert.ok(!Object.hasOwn(c.vars,"GUEST_HOUSE_VISIT_MODE"),"Core mode belongs only to Core");
}
function active(c){
 fence(c);
 if(!Object.hasOwn(c.vars,guestMode)){assert.ok(!Object.hasOwn(c.vars,guestSupplierPin));return false;}
 assert.equal(c.vars[guestMode],"GUEST_V1");
 assert.ok(typeof c.vars[guestSupplierPin]==="string"&&uuid.test(c.vars[guestSupplierPin]));return true;
}
export function resolveGuestHouseBindings(c,inputs){
 fence(c);assert.ok(!Object.hasOwn(c.vars,guestMode)&&!Object.hasOwn(c.vars,guestSupplierPin),"Guest input only from guarded delivery");
 const mode=inputs[guestMode]??"",pin=inputs[guestSupplierPin]??"";
 assert.ok(mode===""||mode==="GUEST_V1");
 if(mode===""){assert.equal(pin,"");return c;}
 assert.ok(typeof pin==="string"&&uuid.test(pin));return {...c,vars:{...c.vars,[guestMode]:mode,[guestSupplierPin]:pin}};
}
function bindings(v,id){
 assert.ok(typeof id==="string"&&uuid.test(id)&&v?.success===true&&v.result?.id===id&&Array.isArray(v.result?.resources?.bindings),"Exact version metadata required");
 const b=v.result.resources.bindings;
 assert.ok(b.every(x=>typeof x?.name==="string"&&typeof x.type==="string")&&new Set(b.map(x=>x.name)).size===b.length,"Ambiguous bindings");
 return b;
}
function one(b,name,type,expected){
 const r=b.filter(x=>x.name===name);
 assert.ok(r.length===1&&r[0].type===type&&Object.entries(expected).every(([k,v])=>r[0][k]===v),"Guest binding mismatch: "+name);
}
export function assertGuestSupplierVersion(c,version,response,previousVersion,previousResponse){
 if(!active(c))return;
 // Initial or changed activation pin must match the independently admitted
 // serving supplier. An unchanged previously admitted pin can follow newer
 // serving versions only while the exact supplier safety contract holds.
 if(previousVersion!==undefined||previousResponse!==undefined){
  const prior=bindings(previousResponse,previousVersion);
  one(prior,"APP_ENV","plain_text",{text:"staging"});
  for(const s of services)one(prior,s.binding,"service",{service:s.service,entrypoint:s.entrypoint});
  verifyStaffRecoveryMail(prior, false);
  assert.ok(!prior.some(x=>x.name==="GUEST_HOUSE_VISIT_MODE"||/BYPASS|INGRESS/i.test(x.name)||(x.type==="service"&&x.service!=="pino-core-staging")));
  const priorMode=prior.find(x=>x.name===guestMode),priorPin=prior.find(x=>x.name===guestSupplierPin);
  if(!priorMode)assert.ok(!priorPin,"Unexpected dormant Guest pin");
  else {
   assert.equal(priorMode.type,"plain_text");assert.equal(priorMode.text,"GUEST_V1");
   assert.ok(priorPin?.type==="plain_text"&&uuid.test(priorPin.text??""),"Previous activation proof missing");
  }
  assert.ok(version===c.vars[guestSupplierPin]||(priorMode?.text==="GUEST_V1"&&priorPin?.text===c.vars[guestSupplierPin]),"Guest activation requires current pin or unchanged admitted pin");
 }else assert.equal(version,c.vars[guestSupplierPin]);
 const b=bindings(response,version);
 one(b,"APP_ENV","plain_text",{text:"staging"});one(b,"DB","d1",{id:db});
 one(b,"GUEST_HOUSE_VISIT_MODE","plain_text",{text:"GUEST_V1"});one(b,"STAFF_PASSWORD_PEPPER","secret_text",{});
 assert.ok(!b.some(x=>x.type==="send_email"||(/G4|ONE_NUMBER|AUTH_TEST|TEST_MODE/i.test(x.name)&&x.type==="plain_text"&&x.text==="true")));
}
export function verifyGuestDeployment(c,version,response){
 const enabled=active(c),b=bindings(response,version);
 verifyStaffRecoveryMail(b, Boolean(c.send_email));
 one(b,"APP_ENV","plain_text",{text:"staging"});
 for(const s of services)one(b,s.binding,"service",{service:s.service,entrypoint:s.entrypoint});
 assert.ok(!b.some(x=>x.name==="GUEST_HOUSE_VISIT_MODE"||/BYPASS|INGRESS/i.test(x.name)||(x.type==="service"&&x.service!=="pino-core-staging")));
 if(enabled){one(b,guestMode,"plain_text",{text:"GUEST_V1"});one(b,guestSupplierPin,"plain_text",{text:c.vars[guestSupplierPin]});}
 else assert.ok(!b.some(x=>x.name===guestMode||x.name===guestSupplierPin));
}