import test from "node:test";
import assert from "node:assert/strict";
import {decodeReceptionPersonRow,receptionPersonAction,receptionPersonKey} from "./reception-person-visit-view";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const center=id(1),person=id(2);
const common={personId:person,centerId:center,displayName:"Mau",visitState:"ABSENT",openVisit:null,welcome:"UNAVAILABLE",allowedAction:"CHECK_IN"};
const student={...common,kind:"STUDENT",studentProfileId:id(3),checkoutPolicy:"VERIFIED_GUARDIAN"};
const guest={...common,kind:"ADULT_GUEST",guestProfileId:id(4),adultEligibility:"VERIFIED",checkoutPolicy:"VERIFIED_ADULT_EXIT"};
const visit={id:id(5),personId:person,centerId:center,checkedInAt:"2026-11-30T10:00:00.000Z",version:1};
function decode(raw:unknown){const r=decodeReceptionPersonRow(raw,center);assert.ok(r);return r}
test("shared check-in, distinct identity",()=>{const s=decode(student),g=decode(guest);assert.equal(receptionPersonAction(s,center,false),"CHECK_IN");assert.equal(receptionPersonAction(g,center,false),"CHECK_IN");assert.notEqual(receptionPersonKey(s),receptionPersonKey(g));assert.equal("studentProfileId" in g,false)});
test("checkout dispatch keeps Student guardian and adult exit distinct",()=>{const s=decode({...student,visitState:"OPEN",openVisit:visit,allowedAction:"CHECK_OUT"}),g=decode({...guest,visitState:"OPEN",openVisit:visit,allowedAction:"CHECK_OUT"});assert.equal(receptionPersonAction(s,center,false),"GUARDIAN_HANDOVER");assert.equal(receptionPersonAction(g,center,false),"ADULT_EXIT");assert.equal(receptionPersonAction(g,center,true),null);assert.equal(receptionPersonAction(s,id(9),false),null)});
test("never infer adult status or mix profiles",()=>{for(const raw of [{...guest,adultEligibility:undefined},{...guest,adultEligibility:"UNKNOWN"},{...guest,studentProfileId:id(3)},{...student,studentProfileId:undefined},{...guest,checkoutPolicy:"VERIFIED_GUARDIAN"},{...student,checkoutPolicy:"VERIFIED_ADULT_EXIT"},{...guest,personId:null},{...guest,centerId:id(9)}])assert.equal(decodeReceptionPersonRow(raw,center),null)});
test("unknown state and capability fail closed",()=>{for(const raw of [{...guest,visitState:"UNKNOWN",allowedAction:null},{...student,allowedAction:null}])assert.equal(receptionPersonAction(decode(raw),center,false),null);for(const raw of [{...guest,visitState:"UNKNOWN"},{...guest,allowedAction:"CHECK_OUT"},{...guest,visitState:"OPEN",openVisit:visit},{...student,openVisit:visit}])assert.equal(decodeReceptionPersonRow(raw,center),null)});
test("open visit requires exact Center Person and positive version",()=>{for(const v of [{...visit,centerId:id(9)},{...visit,personId:id(9)},{...visit,version:0},{...visit,version:1.5},{...visit,checkedInAt:"not date"},null])assert.equal(decodeReceptionPersonRow({...guest,visitState:"OPEN",allowedAction:"CHECK_OUT",openVisit:v},center),null)});
test("optional welcome does not control visit action",()=>{for(const welcome of ["AVAILABLE","UNAVAILABLE","NOT_CONSENTED"])assert.equal(receptionPersonAction(decode({...guest,welcome}),center,false),"CHECK_IN")});
