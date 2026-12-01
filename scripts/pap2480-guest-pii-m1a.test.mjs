import {test} from "node:test";
import assert from "node:assert/strict";
import {build} from "esbuild";
const b=await build({stdin:{contents:'export * from "./app/bo/mytime-guests/guest-pii-m1-fixture.ts";',resolveDir:process.cwd(),sourcefile:"pap2480-test.ts",loader:"ts"},bundle:true,write:false,platform:"node",format:"esm",logLevel:"silent"});
const {createGuestPiiFixture,GUEST_MOCK_SEED}=await import("data:text/javascript;base64,"+Buffer.from(b.outputFiles[0].text).toString("base64"));
test("PAP-2480 linked child has no invented phone; scoped fictional guardian full contact",async()=>{
 const f=createGuestPiiFixture(),r=f.initialRows[0].row;
 assert.equal(r.phone,null);assert.equal(r.guardianPhone,"+84000000000");assert.equal(r.guardianName,"Nguyễn Phụ Huynh Mẫu");
 assert.equal(f.guardianPreview.initial[r.id].guardianPhone,r.guardianPhone);
 assert.deepEqual((await f.port.read(GUEST_MOCK_SEED)).row,r);
 assert.equal(await f.port.read("FOREIGN"),null);
});
test("PAP-2480 fixture commands preserve identity, audit and CAS",async()=>{
 const f=createGuestPiiFixture(),signal=new AbortController().signal;
 assert.equal((await f.port.update.update(GUEST_MOCK_SEED,{name:"Đổi tên mẫu"},"1",{...f.context},signal)).status,"denied");
 assert.equal((await f.port.update.update(GUEST_MOCK_SEED,{guardianPhone:"000"},"1",f.context,signal)).status,"denied");
 const v=await f.port.update.update(GUEST_MOCK_SEED,{name:"Đổi tên mẫu"},"1",f.context,signal);
 assert.equal(v.status,"saved");assert.equal(v.row.guardianPhone,"+84000000000");assert.equal(v.row.updatedAt,null);
 assert.equal((await f.port.update.update(GUEST_MOCK_SEED,{name:"Stale"},"1",f.context,signal)).status,"conflict");
});
test("PAP-2480 synthetic create replay and remount reset",async()=>{
 const f=createGuestPiiFixture(),input={name:"Khách mẫu",gender:"Nữ",phone:"+84000000001",birthDate:"",email:"guest@example.invalid",note:"",category:"Người lớn"};
 const r=await f.port.create(input,"MOCK-REQUEST");
 assert.equal(r.row.phone,input.phone);assert.deepEqual(await f.port.create(input,"MOCK-REQUEST"),r);
 await assert.rejects(()=>f.port.create({...input,name:"Other"},"MOCK-REQUEST"));
 assert.equal(await createGuestPiiFixture().port.read(r.row.id),null);
});