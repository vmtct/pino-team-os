import {currentWelcomeScope,receptionLookup,receptionSubmit} from "./reception-lookup";
import test from "node:test";
import assert from "node:assert/strict";
import type {Assignment} from "./workforce-api";
import {welcomeScopeKey} from "./reception-welcome-scope";

const date="2026-12-20";
const grant={actorId:"pte",centerId:"ct",workDate:date,assignmentId:"a",startsAt:100,expiresAt:200};
const own:Assignment={id:"a",centerId:"ct",workDate:date,status:"ACTIVE",shift:null,
  roleAssignments:[{roleType:"FRONT_DESK",targetType:"CENTER",targetId:"ct"}],
  shiftTemplateId:"tmpl",timeBasis:"SHIFT_TEMPLATE",coverageMode:"FULL_SHIFT",
  effectiveStartLocal:null,effectiveEndLocal:null,termWeekId:null};
const key=(rows:Assignment[],now=100)=>welcomeScopeKey(grant,"pte","ct",date,rows,now);

test("Only the exact current reception occurrence can mount intake",()=>{
  assert.ok(key([own]));
  for(const now of [99,200,201,NaN])assert.equal(key([own],now),null);
  assert.equal(key([]),null);
  assert.equal(key([own,own]),null);
  assert.equal(welcomeScopeKey(grant,"other","ct",date,[own],110),null);
  assert.equal(welcomeScopeKey(grant,"pte","other",date,[own],110),null);
  assert.equal(welcomeScopeKey(grant,"pte","ct","2026-12-21",[own],110),null);
});
test("Role, target, assignment and reconciliation changes revoke the screen",()=>{
  const overrides:Partial<Assignment>[]=[{id:"b"},{status:"CANCELLED"},{roleAssignments:[]},
    {roleAssignments:[{roleType:"TEACHER",targetType:"CENTER",targetId:"ct"}]},
    {roleAssignments:[{roleType:"FRONT_DESK",targetType:"CENTER",targetId:"other"}]},
    {effectiveWork:{assignmentId:"a",reconciliationRequired:true,timeBasis:"SHIFT_TEMPLATE",coverageMode:"FULL_SHIFT",windows:[]}}];
  for(const patch of overrides)assert.equal(key([{...own,...patch}]),null);
});

test("Reception sends consent and shift identifiers and displays only a masked result",async()=>{
  const now=Date.now();
  const scope={...grant,startsAt:now-1000,expiresAt:now+60000};
  const token=now+"."+"a".repeat(64);
  const match={kind:"found",masked:"••••••4567",token};
  const lookup=receptionLookup(scope,[own],()=>welcomeScopeKey(scope,"pte","ct",date,[own],Date.now()),(url,init)=>{
    assert.equal(url,"/api/workforce/reception/intake/lookup");
    assert.equal(init?.method,"POST");
    assert.deepEqual(JSON.parse(String(init?.body)),{centerId:"ct",workDate:date,
      assignmentId:"a",shiftTemplateId:"tmpl",phone:"0901234567",consent:true});
    return Promise.resolve(Response.json({data:match}));
  });
  assert.deepEqual(await lookup("0901234567",true),match);
});

test("Assigned reception sends the same inquiry on retry and accepts only a receipt",async()=>{
  const row:Assignment={...own,effectiveWork:{assignmentId:"a",timeBasis:"SHIFT_TEMPLATE",
    coverageMode:"FULL_SHIFT",reconciliationRequired:false,windows:[{startsLocal:date+"T08:00",
      endsLocal:date+"T10:00",sourceType:"SHIFT_TEMPLATE",sourceIds:[]}]}};
  const active=currentWelcomeScope("pte","ct",date,[row],Date.parse(date+"T09:00:00+07:00"));
  assert.ok(active);
  const now=Date.now();
  const scope={...active,startsAt:now-1000,expiresAt:now+60000};
  const input={phone:"0901234567",interest:"TRIAL",name:"QA",consent:true,requestId:crypto.randomUUID()} as const;
  const bodies:string[]=[];
  const submit=receptionSubmit(scope,[row],()=>welcomeScopeKey(scope,"pte","ct",date,[row],Date.now()),(url,init)=>{
    assert.equal(url,"/api/workforce/reception/intake/submit");
    bodies.push(String(init?.body));
    assert.deepEqual(JSON.parse(String(init?.body)),{...input,centerId:"ct",workDate:date,assignmentId:"a",shiftTemplateId:"tmpl"});
    return Promise.resolve(Response.json({data:{received:true}}));
  });
  await submit(input);
  await submit(input);
  assert.equal(bodies[0],bodies[1]);
});
