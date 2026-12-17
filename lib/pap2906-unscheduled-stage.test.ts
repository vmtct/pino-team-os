import {test} from "node:test";
import assert from "node:assert/strict";
import {PAP2906_QA_CENTER,unscheduledReviewEnabled,unscheduledTosReviewEnabled,canPresentUnscheduledReview} from "./pap2906-unscheduled-stage";
const qa=PAP2906_QA_CENTER,date="2026-12-17",empty={current:null,warnings:{},assignments:[]};
test("PAP2906 default off, exact QA and staging only",()=>{
 assert.equal(unscheduledReviewEnabled({},qa),false);
 assert.equal(unscheduledReviewEnabled({APP_ENV:"production",PAP2906_M1_REVIEW:"enabled"},qa),false);
 assert.equal(unscheduledReviewEnabled({APP_ENV:"staging",PAP2906_M1_REVIEW:"enabled"},"pilot"),false);
 assert.equal(unscheduledReviewEnabled({APP_ENV:"staging",PAP2906_M1_REVIEW:"enabled"},qa),true);
});
test("PAP2906 requires actual scope, successful read and no active assignment or session",()=>{
 assert.equal(canPresentUnscheduledReview(true,true,qa,date,empty),true);
 assert.equal(canPresentUnscheduledReview(false,true,qa,date,empty),false);
 assert.equal(canPresentUnscheduledReview(true,undefined,qa,date,empty),false);
 assert.equal(canPresentUnscheduledReview(true,true,"pilot",date,empty),false);
 assert.equal(canPresentUnscheduledReview(true,true,qa,date,{...empty,current:{status:"OPEN"}}),false);
 assert.equal(canPresentUnscheduledReview(true,true,qa,date,{...empty,warnings:{timekeeping:"failed"}}),false);
 assert.equal(canPresentUnscheduledReview(true,true,qa,date,{...empty,assignments:[{centerId:qa,workDate:date,status:"ACTIVE"}]}),false);
 assert.equal(canPresentUnscheduledReview(true,true,qa,date,{...empty,assignments:[{centerId:qa,workDate:date,status:"CANCELLED"}]}),true);
});

test("PAP2906 mock stays exact even after PAP2914 broadens real clock ACL",()=>{
 const env={APP_ENV:"staging",PAP2906_M1_REVIEW:"enabled",TOS_SHIFT_RUNTIME_ACTOR_ID:"staff-actor",TOS_SHIFT_RUNTIME_STAFF_ID:"staff-id"};
 const proof={centerId:qa,actorId:"staff-actor",staffId:"staff-id"};
 assert.equal(unscheduledTosReviewEnabled(env,proof),true);
 assert.equal(unscheduledTosReviewEnabled(env,{...proof,actorId:"other"}),false);
 assert.equal(unscheduledTosReviewEnabled(env,{...proof,staffId:"other"}),false);
 assert.equal(unscheduledTosReviewEnabled({...env,TOS_SHIFT_RUNTIME_STAFF_ID:undefined},proof),false);
});
