import assert from "node:assert/strict";
import test from "node:test";
import fs from "node:fs";
import os from "node:os";
import path from "node:path";
import {spawnSync} from "node:child_process";
import {checklistFlag,checklistIds,resolveChecklistReviewBindings} from "./pap2451-checklist-guarded-inputs.mjs";
const base=JSON.parse(fs.readFileSync(new URL("../wrangler.team-release.json",import.meta.url),"utf8"));
const ids=["11111111-1111-7111-8111-111111111111","22222222-2222-7222-8222-222222222222","33333333-3333-7333-8333-333333333333"];
const valid=Object.fromEntries([[checklistFlag,"enabled"],...checklistIds.map((k,i)=>[k,ids[i]])]);
test("PAP-2451 guarded inputs absent or dormant: no activation and no changes",()=>{
 assert.equal(resolveChecklistReviewBindings(base,{}),base);
 assert.equal(resolveChecklistReviewBindings(base,{...valid,[checklistFlag]:""}),base);
});
test("PAP-2451 guarded inputs enable only exact four values and preserve Camera and every existing binding",()=>{
 const existing={...base,vars:{...base.vars,CAMERA_M1_REVIEW_CENTER_ID:ids[0],BO_CAMERA_M1_REVIEW_ACTOR_ID:ids[1],TOS_CAMERA_M1_REVIEW_ACTOR_ID:ids[2]}};
 const before=structuredClone(existing),out=resolveChecklistReviewBindings(existing,valid);
 assert.deepEqual(existing,before);
 assert.deepEqual(out,{...before,vars:{...before.vars,...valid}});
 assert.equal(out.keep_vars,false);
});
test("PAP-2451 fail closed for partial, malformed, aliased, synthetic or unapproved activation",()=>{
 for(const patch of [{[checklistIds[0]]:""},{[checklistIds[1]]:"INVALID"},{[checklistIds[2]]:ids[1]},{[checklistIds[0]]:"00000000-0000-7000-8000-000000000002"},{[checklistFlag]:"true"},{[checklistIds[2]]:ids[2].replace("-7333-","-4333-")}])assert.throws(()=>resolveChecklistReviewBindings(base,{...valid,...patch}));
 assert.throws(()=>resolveChecklistReviewBindings(base,{[checklistIds[0]]:ids[0]}));
});
test("PAP-2451 fail closed outside guarded config and reject tracked input",()=>{
 for(const patch of [{name:"pino-team-os"},{keep_vars:true},{vars:{...base.vars,APP_ENV:"production"}},{vars:{...base.vars,BO_UI_ONLY:"disabled"}},{vars:{...base.vars,[checklistFlag]:"enabled"}},{vars:{...base.vars,[checklistIds[0]]:ids[0]}}])assert.throws(()=>resolveChecklistReviewBindings({...base,...patch},valid));
});

test("PAP-2451 guarded workflow's actual resolver step preserves Camera, fails closed and creates config once",()=>{
 const yaml=fs.readFileSync(new URL("../.github/workflows/candidate-staging-deploy.yml",import.meta.url),"utf8");
 const step=yaml.match(/- name: Resolve optional Camera and Checklist review bindings for guarded Staging\r?\n([\s\S]*?)\r?\n      - run: npm ci/);
 assert.ok(step);
 for(const key of [checklistFlag,...checklistIds])assert.ok(step[1].includes(key+": "+String.fromCharCode(36)+"{{ secrets."+key+" }}"));
 const script=step[1].match(/node --input-type=module - <<'NODE'\r?\n([\s\S]*?)\r?\n          NODE/);
 assert.ok(script);
 assert.ok(yaml.includes("node --test scripts/pap2451-checklist-guarded-inputs.test.mjs"));
 const camera=Object.fromEntries(["CAMERA_M1_REVIEW_CENTER_ID","BO_CAMERA_M1_REVIEW_ACTOR_ID","TOS_CAMERA_M1_REVIEW_ACTOR_ID"].map((k,i)=>[k,ids[i]]));
 const dir=fs.mkdtempSync(path.join(os.tmpdir(),"pap2451-guarded-config-"));
 try{
  fs.mkdirSync(path.join(dir,"scripts"));
  fs.copyFileSync(new URL("./pap2822-mission-tag-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap2822-mission-tag-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap2524-lesson-review-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap2524-lesson-review-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap2906-unscheduled-review-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap2906-unscheduled-review-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap2917-pathway-review-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap2917-pathway-review-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap944-shift-lead-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap944-shift-lead-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap2451-checklist-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap2451-checklist-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap2489-checklist-runtime-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap2489-checklist-runtime-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap1431-shift-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap1431-shift-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap1432-bo-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap1432-bo-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap2472-post-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap2472-post-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap1568-guest-house-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap1568-guest-house-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap2768-student-house-guarded-inputs.mjs",import.meta.url),path.join(dir,"scripts","pap2768-student-house-guarded-inputs.mjs"));
  fs.copyFileSync(new URL("./pap2931-staff-recovery-binding.mjs",import.meta.url),path.join(dir,"scripts","pap2931-staff-recovery-binding.mjs"));
  fs.writeFileSync(path.join(dir,"wrangler.team-release.json"),JSON.stringify(base));
  const output=path.join(dir,".wrangler.guarded-staging.generated.json");
  const readConfig=()=>{
    const config=JSON.parse(fs.readFileSync(output,"utf8"));
    assert.deepEqual(config.send_email,[{name:"PINO_STAFF_PASSWORD_EMAIL",allowed_sender_addresses:["no-reply@pinohouse.art"]}]);
    assert.equal(config.vars.STAFF_PASSWORD_RESET_FROM_EMAIL,"no-reply@pinohouse.art");
    delete config.send_email;
    delete config.vars.STAFF_PASSWORD_RESET_FROM_EMAIL;
    return config;
  };
  const post={BO_POST_DIRECT_M1_REVIEW:"enabled",BO_POST_DIRECT_M1_ACTOR_ID:ids[1],BO_POST_DIRECT_M1_CENTER_ID:ids[0]};
  for(const key of Object.keys(post))assert.ok(step[1].includes(key+": "+String.fromCharCode(36)+"{{ secrets."+key+" }}"));
  const run=(inputs)=>spawnSync(process.execPath,["--input-type=module","-"],{cwd:dir,env:{...(process.platform==="win32"?{SystemRoot:process.env.SystemRoot??"C:\\Windows"}:{}),...inputs},input:script[1],encoding:"utf8",timeout:10000});
  const absent=run(camera);assert.equal(absent.status,0,absent.stderr);assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera}});
  assert.notEqual(run({...camera,...valid}).status,0,"must not overwrite generated config");
  fs.unlinkSync(output);
  const enabled=run({...camera,...valid});assert.equal(enabled.status,0,enabled.stderr);assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera,...valid}});
  fs.unlinkSync(output);
  const checklistRuntime={CHECKLIST_M3_RUNTIME:"enabled",CHECKLIST_M3_CORE_VERSION_ID:"55555555-5555-4555-8555-555555555555"};
  for(const key of Object.keys(checklistRuntime))assert.ok(step[1].includes(key+": "+String.fromCharCode(36)+"{{ secrets."+key+" }}"));
  const liveChecklist=run({...camera,...valid,...checklistRuntime});assert.equal(liveChecklist.status,0,liveChecklist.stderr);
  assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera,...valid,...checklistRuntime,CHECKLIST_M1_REVIEW:"disabled"}});
  fs.unlinkSync(output);
  for(const bad of [{...camera,...checklistRuntime},{...camera,...valid,CHECKLIST_M3_RUNTIME:"enabled"},{...camera,...valid,CHECKLIST_M3_CORE_VERSION_ID:checklistRuntime.CHECKLIST_M3_CORE_VERSION_ID},{...camera,...valid,...checklistRuntime,CHECKLIST_M3_CORE_VERSION_ID:"bad"}]){assert.notEqual(run(bad).status,0);assert.equal(fs.existsSync(output),false);}
  const runtime={TOS_SHIFT_RUNTIME_ADMISSION:"enabled",TOS_SHIFT_RUNTIME_ACTOR_ID:ids[2],TOS_SHIFT_RUNTIME_STAFF_ID:"44444444-4444-7444-8444-444444444444",TOS_SHIFT_RUNTIME_CENTER_ID:ids[0],TOS_SHIFT_RUNTIME_CORE_VERSION_ID:"55555555-5555-4555-8555-555555555555"};
  const activated=run({...camera,...valid,...runtime});assert.equal(activated.status,0,activated.stderr);assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera,...valid,...runtime,TOS_CAMERA_M1_REVIEW:"disabled"}});
  assert.notEqual(run({...camera,...runtime}).status,0);fs.unlinkSync(output);
  const bo={BO_TIMEKEEPING_EVIDENCE_RUNTIME:"enabled"};
  const boOnly=run({...camera,...bo});assert.equal(boOnly.status,0,boOnly.stderr);assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera,...bo,BO_CAMERA_M1_REVIEW:"disabled"}});fs.unlinkSync(output);
  const both=run({...camera,...valid,...runtime,...bo});assert.equal(both.status,0,both.stderr);assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera,...valid,...runtime,...bo,TOS_CAMERA_M1_REVIEW:"disabled",BO_CAMERA_M1_REVIEW:"disabled"}});fs.unlinkSync(output);
  const postOnly=run({...camera,...post});assert.equal(postOnly.status,0,postOnly.stderr);assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera,...post}});fs.unlinkSync(output);
  const all=run({...camera,...valid,...runtime,...bo,...post});assert.equal(all.status,0,all.stderr);assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera,...valid,...runtime,...bo,...post,TOS_CAMERA_M1_REVIEW:"disabled",BO_CAMERA_M1_REVIEW:"disabled"}});fs.unlinkSync(output);
  const allLive=run({...camera,...valid,...checklistRuntime,...runtime,...bo,...post});assert.equal(allLive.status,0,allLive.stderr);assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera,...valid,...checklistRuntime,...runtime,...bo,...post,CHECKLIST_M1_REVIEW:"disabled",TOS_CAMERA_M1_REVIEW:"disabled",BO_CAMERA_M1_REVIEW:"disabled"}});fs.unlinkSync(output);
  const guest={TOS_GUEST_HOUSE_MODE:"GUEST_V1",TOS_GUEST_HOUSE_CORE_VERSION_ID:"66666666-6666-4666-8666-666666666666"};
  for(const key of Object.keys(guest))assert.ok(step[1].includes(key+": "+String.fromCharCode(36)+"{{ secrets."+key+" }}"));
  const allGuest=run({...camera,...valid,...checklistRuntime,...runtime,...bo,...post,...guest});assert.equal(allGuest.status,0,allGuest.stderr);assert.deepEqual(readConfig(),{...base,vars:{...base.vars,...camera,...valid,...checklistRuntime,...runtime,...bo,...post,...guest,CHECKLIST_M1_REVIEW:"disabled",TOS_CAMERA_M1_REVIEW:"disabled",BO_CAMERA_M1_REVIEW:"disabled"}});fs.unlinkSync(output);
  for(const bad of [{TOS_GUEST_HOUSE_MODE:"GUEST_V1"},{TOS_GUEST_HOUSE_CORE_VERSION_ID:guest.TOS_GUEST_HOUSE_CORE_VERSION_ID},{...guest,TOS_GUEST_HOUSE_MODE:"HOLD"}]){assert.notEqual(run({...camera,...bad}).status,0);assert.equal(fs.existsSync(output),false);}
  // PAP-2768: run the real guarded resolver with Gift enabled alongside every existing runtime.
  const gift={STUDENT_HOUSE_M1_REVIEW:"enabled",STUDENT_HOUSE_M1_REVIEW_ACTOR_ID:ids[2],STUDENT_HOUSE_M1_REVIEW_CENTER_ID:ids[0]};
  for(const key of Object.keys(gift))assert.ok(step[1].includes(key+": "+String.fromCharCode(36)+"{{ secrets."+key+" }}"));
  const combined={...camera,...valid,...checklistRuntime,...runtime,...bo,...post,...guest};
  const expected={...base,vars:{...base.vars,...combined,CHECKLIST_M1_REVIEW:"disabled",TOS_CAMERA_M1_REVIEW:"disabled",BO_CAMERA_M1_REVIEW:"disabled"}};
  const dormant=run({...combined,...gift,STUDENT_HOUSE_M1_REVIEW:""});assert.equal(dormant.status,0,dormant.stderr);assert.deepEqual(readConfig(),expected);fs.unlinkSync(output);
  const allGift=run({...combined,...gift});assert.equal(allGift.status,0,allGift.stderr);assert.deepEqual(readConfig(),{...expected,vars:{...expected.vars,...gift}});fs.unlinkSync(output);
  const nativeGift={...gift,STUDENT_HOUSE_M1_REVIEW:"native-async",STUDENT_HOUSE_M1_REVIEW_STUDENT_PROFILE_ID:"77777777-7777-7777-8777-777777777777",STUDENT_HOUSE_M1_REVIEW_SELF_ID:"88888888-8888-7888-8888-888888888888"};
  for(const key of Object.keys(nativeGift))assert.ok(step[1].includes(key+": "+String.fromCharCode(36)+"{{ secrets."+key+" }}"));
  const allNative=run({...combined,...nativeGift});assert.equal(allNative.status,0,allNative.stderr);assert.deepEqual(readConfig(),{...expected,vars:{...expected.vars,...nativeGift}});fs.unlinkSync(output);
  for(const bad of [{...nativeGift,STUDENT_HOUSE_M1_REVIEW_SELF_ID:""},{...nativeGift,STUDENT_HOUSE_M1_REVIEW_SELF_ID:ids[2]}]){assert.notEqual(run({...combined,...bad}).status,0);assert.equal(fs.existsSync(output),false);}
  for(const bad of [{...gift,STUDENT_HOUSE_M1_REVIEW_ACTOR_ID:""},{...gift,STUDENT_HOUSE_M1_REVIEW_CENTER_ID:ids[2]},{...gift,STUDENT_HOUSE_M1_REVIEW:"true"},{STUDENT_HOUSE_M1_REVIEW:"enabled"}]){assert.notEqual(run({...combined,...bad}).status,0);assert.equal(fs.existsSync(output),false);}
  for(const bad of [{...post,BO_POST_DIRECT_M1_ACTOR_ID:""},{...post,BO_POST_DIRECT_M1_CENTER_ID:ids[1]},{...post,BO_POST_DIRECT_M1_REVIEW:"true"},{BO_POST_DIRECT_M1_ACTOR_ID:ids[1]}]){assert.notEqual(run({...camera,...bad}).status,0);assert.equal(fs.existsSync(output),false);}
  for(const bad of [{...bo},{...camera,BO_TIMEKEEPING_EVIDENCE_RUNTIME:"true"},{...camera,...bo,BO_CAMERA_M1_REVIEW_ACTOR_ID:ids[0]},{...camera,...runtime,TOS_SHIFT_RUNTIME_ACTOR_ID:ids[1]},{...camera,...runtime,TOS_SHIFT_RUNTIME_CORE_VERSION_ID:""},{...camera,...runtime,TOS_SHIFT_RUNTIME_ADMISSION:""},{...camera,[checklistFlag]:"enabled"},{...camera,...valid,[checklistIds[1]]:""},{...camera,...valid,[checklistFlag]:"true"}]){assert.notEqual(run(bad).status,0);assert.equal(fs.existsSync(output),false);}
  // PAP-2822: exact Mission Tag fixtures compose with all existing guarded inputs.
  const mission={HO_MISSION_TAG_STAGE_REVIEW:"1",HO_MISSION_TAG_REVIEW_EMPTY_BASELINE:JSON.stringify(["01a27008-94ea-760b-a781-02caee54fc9c","01a27aae-c88f-7570-8b48-be465bddadce"])};
  for(const key of Object.keys(mission))assert.ok(!step[1].includes(key+": "+String.fromCharCode(36)+"{{ secrets."+key+" }}"));
  const allMission=run({...combined,...nativeGift,...mission});assert.equal(allMission.status,0,allMission.stderr);assert.deepEqual(readConfig(),{...expected,vars:{...expected.vars,...nativeGift,...mission}});fs.unlinkSync(output);
  // PAP-2917: actual resolver composition preserves all earlier guarded scopes.
  const pathway={PATHWAY_M1_REVIEW:"enabled",PATHWAY_M1_REVIEW_CENTER_ID:ids[0],TOS_PATHWAY_M1_REVIEW_ACTOR_ID:ids[2],PATHWAY_M1_REVIEW_CLASS_ID:ids[1],PATHWAY_M1_REVIEW_LOCAL_DATE:"2026-12-19"};
  for(const key of Object.keys(pathway))assert.ok(step[1].includes(key+": "+String.fromCharCode(36)+"{{ secrets."+key+" }}"));
  const pathRun=run({...combined,...nativeGift,...mission,...pathway});assert.equal(pathRun.status,0,pathRun.stderr);assert.deepEqual(readConfig(),{...expected,vars:{...expected.vars,...nativeGift,...mission,...pathway}});fs.unlinkSync(output);
  assert.notEqual(run({...combined,...pathway,PATHWAY_M1_REVIEW_CLASS_ID:""}).status,0);assert.equal(fs.existsSync(output),false);
  // PAP-944: the actual guarded resolver composes paired Shift Lead inputs with existing fixtures.
  const shiftLead={TOS_SHIFT_LEAD_WORKSPACE_ADMISSION:"enabled",TOS_SHIFT_LEAD_CORE_VERSION_ID:runtime.TOS_SHIFT_RUNTIME_CORE_VERSION_ID};
  for(const key of Object.keys(shiftLead))assert.ok(step[1].includes(key+": "+String.fromCharCode(36)+"{{ secrets."+key+" }}"));
  const allLead=run({...combined,...nativeGift,...mission,...pathway,...shiftLead});assert.equal(allLead.status,0,allLead.stderr);assert.deepEqual(readConfig(),{...expected,vars:{...expected.vars,...nativeGift,...mission,...pathway,...shiftLead}});fs.unlinkSync(output);
  for(const bad of [{TOS_SHIFT_LEAD_WORKSPACE_ADMISSION:"enabled"},{TOS_SHIFT_LEAD_CORE_VERSION_ID:shiftLead.TOS_SHIFT_LEAD_CORE_VERSION_ID},{...shiftLead,TOS_SHIFT_LEAD_CORE_VERSION_ID:"invalid"},{...shiftLead,TOS_SHIFT_LEAD_WORKSPACE_ADMISSION:"true"}]){assert.notEqual(run({...combined,...bad}).status,0);assert.equal(fs.existsSync(output),false);}
  // PAP-2906: the actual guarded workflow retains independent fixtures and exact QA-only scope.
  const qaAdditional={CAMERA_RUNTIME_ADDITIONAL_CENTER_ID:"01a2724a-8c36-7c8f-ad95-d9e3521fff6d"},review={PAP2906_M1_REVIEW_STAGING_ACTIVATE:"1"};
  const allReview=run({...combined,...nativeGift,...mission,...qaAdditional,...review});assert.equal(allReview.status,0,allReview.stderr);assert.deepEqual(readConfig(),{...expected,vars:{...expected.vars,...nativeGift,...mission,...qaAdditional,PAP2906_M1_REVIEW:"enabled"}});fs.unlinkSync(output);
  for(const bad of [{...review},{...qaAdditional,PAP2906_M1_REVIEW_STAGING_ACTIVATE:"true"}]){assert.notEqual(run({...combined,...nativeGift,...mission,...bad}).status,0);assert.equal(fs.existsSync(output),false);}
  for(const bad of [{...mission,HO_MISSION_TAG_REVIEW_EMPTY_BASELINE:"[]"},{...mission,HO_MISSION_TAG_STAGE_REVIEW:""},{HO_MISSION_TAG_STAGE_REVIEW:"1"}]){assert.notEqual(run({...combined,...nativeGift,...bad}).status,0);assert.equal(fs.existsSync(output),false);}
 }finally{fs.rmSync(dir,{recursive:true,force:true});}
});