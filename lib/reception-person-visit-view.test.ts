import test from "node:test";
import assert from "node:assert/strict";
import {decodeReceptionPersonRow,receptionPersonAction,receptionPersonKey} from "./reception-person-visit-view";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),person=id(2);
const common={personId:person,centerId:center,displayName:"Mau",visitState:"ABSENT",openVisit:null,welcome:"UNAVAILABLE",allowedAction:"CHECK_IN"};
const student={...common,kind:"STUDENT",studentProfileId:id(3),checkoutPolicy:"VERIFIED_GUARDIAN"};
const guest={...common,kind:"ADULT_GUEST",guestProfileId:id(4),adultEligibility:"CURRENT_VERIFIED",entryEligible:true,guestVersion:2,personVersion:3};
const guestVisit={id:id(5),checkedInAt:"2026-11-30T10:00:00.000Z",version:1};
const studentVisit={...guestVisit,personId:person,centerId:center};
function decode(raw:unknown){const r=decodeReceptionPersonRow(raw,center);assert.ok(r);return r}
test("shared check-in, distinct identity",()=>{
 const s=decode(student),g=decode(guest);
 assert.equal(receptionPersonAction(s,center,false),"CHECK_IN");
 assert.equal(receptionPersonAction(g,center,false),"CHECK_IN");
 assert.notEqual(receptionPersonKey(s),receptionPersonKey(g));
 assert.equal("studentProfileId" in g,false);
 assert.deepEqual(g,{...guest,checkoutPolicy:"VERIFIED_ADULT_EXIT"});
});
test("checkout dispatch keeps Student guardian and adult exit distinct",()=>{
 const s=decode({...student,visitState:"OPEN",openVisit:studentVisit,allowedAction:"CHECK_OUT"});
 const g=decode({...guest,visitState:"OPEN",openVisit:guestVisit,allowedAction:"CHECK_OUT"});
 assert.equal(receptionPersonAction(s,center,false),"GUARDIAN_HANDOVER");
 assert.equal(receptionPersonAction(g,center,false),"ADULT_EXIT");
 assert.equal(receptionPersonAction(g,center,true),null);
 assert.equal(receptionPersonAction(s,id(9),false),null);
});
test("historically verified adult can exit after demographic correction, never reenter",()=>{
 const corrected={...guest,entryEligible:false,adultEligibility:"ENTRY_VERIFIED",visitState:"OPEN",openVisit:guestVisit,allowedAction:"CHECK_OUT",guestVersion:4};
 const row=decode(corrected);
 assert.deepEqual(row,{...corrected,checkoutPolicy:"VERIFIED_ADULT_EXIT"});
 assert.equal(receptionPersonAction(row,center,false),"ADULT_EXIT");
 assert.equal(decodeReceptionPersonRow({...corrected,visitState:"ABSENT",openVisit:null,allowedAction:"CHECK_IN"},center),null);
});
test("never infer adult status or mix profiles",()=>{
 for(const raw of [{...guest,adultEligibility:undefined},{...guest,adultEligibility:"UNKNOWN"},{...guest,adultEligibility:"VERIFIED"},{...guest,studentProfileId:id(3)},{...student,studentProfileId:undefined},{...guest,checkoutPolicy:"VERIFIED_GUARDIAN"},{...student,checkoutPolicy:"VERIFIED_ADULT_EXIT"},{...guest,personId:null},{...guest,centerId:id(9)},{...guest,guestVersion:0},{...guest,personVersion:undefined}])assert.equal(decodeReceptionPersonRow(raw,center),null);
});
test("unknown state and capability fail closed",()=>{
 for(const raw of [{...student,visitState:"UNKNOWN",allowedAction:null},{...student,allowedAction:null},{...guest,allowedAction:null}])assert.equal(receptionPersonAction(decode(raw),center,false),null);
 for(const raw of [{...guest,visitState:"UNKNOWN",allowedAction:null},{...guest,allowedAction:"CHECK_OUT"},{...guest,visitState:"OPEN",openVisit:guestVisit},{...student,openVisit:studentVisit}])assert.equal(decodeReceptionPersonRow(raw,center),null);
});
test("Guest exact open visit and Student Center Person proof",()=>{
 for(const v of [{...guestVisit,centerId:id(9)},{...guestVisit,personId:id(9)},{...guestVisit,version:0},{...guestVisit,version:2},{...guestVisit,version:1.5},{...guestVisit,checkedInAt:"not date"},null])assert.equal(decodeReceptionPersonRow({...guest,visitState:"OPEN",allowedAction:"CHECK_OUT",openVisit:v},center),null);
 for(const v of [{...studentVisit,centerId:id(9)},{...studentVisit,personId:id(9)},{...studentVisit,version:0},null])assert.equal(decodeReceptionPersonRow({...student,visitState:"OPEN",allowedAction:"CHECK_OUT",openVisit:v},center),null);
});
test("optional welcome does not control Student action and Guest cannot fabricate welcome",()=>{
 for(const welcome of ["AVAILABLE","UNAVAILABLE","NOT_CONSENTED"])assert.equal(receptionPersonAction(decode({...student,welcome}),center,false),"CHECK_IN");
 assert.equal(receptionPersonAction(decode(guest),center,false),"CHECK_IN");
 for(const welcome of ["AVAILABLE","NOT_CONSENTED"])assert.equal(decodeReceptionPersonRow({...guest,welcome},center),null);
});
