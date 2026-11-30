import assert from "node:assert/strict";
import test from "node:test";
import { checklistSeed as seed, saveChecklistItem, updateAssignment, requirementsFor, checklistFingerprint, openChecklistFixture } from "../lib/pap2439-checklist-fixture.ts";
const ctx={classId:seed.assignment.classId,occurrenceId:"occurrence-01",centerId:"center-fixture",openerId:"staff-fixture",diaryOnly:false};
const photo=(itemId=null,id="photo-01")=>({id,itemId,occurrenceId:ctx.occurrenceId,centerId:ctx.centerId,actorId:ctx.openerId});
const req=(fixture=seed,context=ctx)=>requirementsFor(fixture,context);
const input=(fixture=seed)=>({fingerprint:checklistFingerprint(req(fixture)),answers:req(fixture).map(item=>({itemId:item.id,checked:true,...(item.mode==="CHECK_PHOTO"?{photo:photo(item.id,item.id)}:{})}))});
test("catalog create, edit, publish and stale version",()=>{
 const created=saveChecklistItem(seed.catalog,{id:"new",label:"  Test  ",mode:"CHECK",status:"DRAFT"});
 assert.equal(created.at(-1).label,"Test");
 const published=saveChecklistItem(created,{...created.at(-1),status:"PUBLISHED"},1);
 assert.equal(published.at(-1).version,2);
 assert.throws(()=>saveChecklistItem(published,{...published.at(-1),label:"old"},1),/STALE_ITEM/);
});
test("assignment order, duplicate, draft and CAS",()=>{
 const a=updateAssignment(seed.catalog,seed.assignment,["checklist-02","checklist-01"],1);
 assert.deepEqual(req({...seed,assignment:a}).map(i=>i.id),a.itemIds);
 assert.throws(()=>updateAssignment(seed.catalog,a,["checklist-01","checklist-01"],2),/DUPLICATE/);
 assert.throws(()=>updateAssignment(seed.catalog,a,["checklist-03"],2),/UNAVAILABLE/);
 assert.throws(()=>updateAssignment(seed.catalog,a,[],1),/STALE/);
});
test("photo-required opening creates snapshot; retry returns same receipt; edits do not change it",()=>{
 const opened=openChecklistFixture(seed,ctx,input(),ctx);
 assert.equal(opened.receipts[0].answers.length,2);
 assert.equal(opened.receipts[0].setupPhoto,undefined);
 assert.equal(openChecklistFixture(opened,ctx,input(),ctx),opened);
 const catalog=saveChecklistItem(seed.catalog,{...seed.catalog[0],label:"New label"},1);
 assert.equal(req({...opened,catalog})[0].label,"New label");
 assert.equal(opened.receipts[0].requirements[0].label,seed.catalog[0].label);
 assert.throws(()=>openChecklistFixture({...seed,catalog},ctx,input(),ctx),/STALE_REQUIREMENTS/);
});
test("checkbox-only and empty requirements open without any photo; generic setup photo rejected",()=>{
 const fixture={...seed,assignment:updateAssignment(seed.catalog,seed.assignment,["checklist-01"],1)};
 const opened=openChecklistFixture(fixture,ctx,input(fixture),ctx);
 assert.equal(opened.receipts.length,1);
 assert.equal(opened.receipts[0].setupPhoto,undefined);
 assert.equal(opened.receipts[0].answers[0].photo,undefined);
 assert.throws(()=>openChecklistFixture(fixture,ctx,{...input(fixture),setupPhoto:photo()},ctx),/UNEXPECTED_SETUP_PHOTO/);
 assert.equal(fixture.receipts.length,0);
 const empty={...seed,assignment:updateAssignment(seed.catalog,seed.assignment,[],1)};
 const noItems=openChecklistFixture(empty,ctx,input(empty),ctx);
 assert.equal(noItems.receipts.length,1);
 assert.deepEqual(noItems.receipts[0].answers,[]);
 assert.equal(noItems.receipts[0].setupPhoto,undefined);
});
test("unchecked, wrong scope, wrong photo and duplicate photo are rejected",()=>{
 const i=input();assert.throws(()=>openChecklistFixture(seed,ctx,{...i,answers:[{...i.answers[0],checked:false},i.answers[1]]},ctx),/UNCHECKED/);
 assert.throws(()=>openChecklistFixture(seed,{...ctx,centerId:"foreign"},i,ctx),/WRONG_CONTEXT/);
 assert.throws(()=>openChecklistFixture(seed,ctx,{...i,answers:[i.answers[0],{...i.answers[1],photo:{...i.answers[1].photo,actorId:"foreign"}}]},ctx),/INVALID_PHOTO/);
 const catalog=saveChecklistItem(seed.catalog,{...seed.catalog[0],mode:"CHECK_PHOTO"},1);
 const fixture={...seed,catalog}; const both=input(fixture);
 assert.throws(()=>openChecklistFixture(fixture,ctx,{...both,answers:both.answers.map(a=>({...a,photo:photo(a.itemId,"same")}))},ctx),/DUPLICATE_PHOTO/);
});
test("diary-only bypass does not create opening evidence; retired items disappear from new requirements",()=>{
 const diary={...ctx,diaryOnly:true};assert.equal(openChecklistFixture(seed,diary,{fingerprint:"",answers:[]},diary),seed);
 const catalog=saveChecklistItem(seed.catalog,{...seed.catalog[0],status:"RETIRED"},1);
 assert.deepEqual(req({...seed,catalog}).map(i=>i.id),["checklist-02"]);
})
test("each subsequent occurrence uses current published requirements",()=>{
 const opened=openChecklistFixture(seed,ctx,input(),ctx);
 const catalog=saveChecklistItem(opened.catalog,{...opened.catalog[0],label:"Revised"},1);
 const updated={...opened,catalog};
 const next={...ctx,occurrenceId:"occurrence-02"};
 const requirements=req(updated,next);
 const answers=requirements.map(item=>({itemId:item.id,checked:true,...(item.mode==="CHECK_PHOTO"?{photo:{...photo(item.id,"next-photo"),occurrenceId:next.occurrenceId}}:{})}));
 const twice=openChecklistFixture(updated,next,{fingerprint:checklistFingerprint(requirements),answers},next);
 assert.equal(twice.receipts.length,2);
 assert.equal(twice.receipts[0].requirements[0].label,seed.catalog[0].label);
 assert.equal(twice.receipts[1].requirements[0].label,"Revised");
 assert.equal(openChecklistFixture(twice,next,{fingerprint:checklistFingerprint(requirements),answers},next),twice);
});

test("R2 mock media is a pinned isolated derivative of public source",async()=>{
 const {checklistMockMedia:media}=await import("../app/bo/opening-evidence/checklist-mock-media.ts");
 const {createHash}=await import("node:crypto");
 assert.equal(media.sourceUrl,"https://assets.pinohouse.art/site/pianohouse/sheet-music-on-piano.png");
 assert.equal(media.sourceSha256,"b43c9318a2e4a6f2b581fe634c6fb2bbe0cee40d9cef018a0b4f0b6302c14e42");
 assert.equal(createHash("sha256").update(Buffer.from(media.src.split(",")[1],"base64")).digest("hex"),media.fixtureSha256);
 assert.equal(media.fixtureSha256,"c4eefc69275fb759c30eac355866d9c70c51ac6022dc989a6a0463f400d4aeb9");
 assert.deepEqual([media.width,media.height],[640,480]);
});
