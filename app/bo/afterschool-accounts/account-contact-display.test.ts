import test from "node:test";
import assert from "node:assert/strict";
import {accountPhoneLabel,decodeActivationOption,personOptionPhone} from "./account-contact-display";
test("PAP-2479 full account contact only from explicit typed field, legacy fallback retained",()=>{
 assert.equal(accountPhoneLabel("+84000000000","+8••••00"),"+84000000000");
 assert.equal(accountPhoneLabel(undefined,"+8••••00"),"+8••••00");
 assert.equal(accountPhoneLabel(null,null),"—");
 assert.equal(accountPhoneLabel(undefined,"+84000000000"),"—");
 for(const bad of ["0900000000","123456","••••",{},42])assert.throws(()=>accountPhoneLabel(bad,"+8••••00"));
});
test("PAP-2479 Person picker projects exact full contact without unrelated or credential fields",()=>{
 const old={personId:"01912345-6789-7abc-8def-000000000001",displayName:"QA Person",roles:["Parent"],mobileLastFour:"0001"};
 const full={...old,mobileDisplay:"+84000000001"};
 assert.equal(personOptionPhone(decodeActivationOption(old)),"•••• 0001");
 assert.deepEqual(decodeActivationOption({...full,temporaryPin:"123456"}),full);
 assert.equal(personOptionPhone(decodeActivationOption(full)),full.mobileDisplay);
 assert.equal(personOptionPhone(decodeActivationOption({...old,mobileLastFour:null})),null);
 for(const bad of [{...full,mobileDisplay:"+84000000002"},{...full,mobileDisplay:"123456"},{...full,roles:["Parent","Parent"]},{...full,roles:["Founder"]},{...full,personId:"bad"}])assert.throws(()=>decodeActivationOption(bad));
});
