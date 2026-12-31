import test from "node:test";import assert from "node:assert/strict";import type {StaffDutyBoard} from "./workforce-api";import type {ShiftLeadEntryProof} from "./tos-shift-lead-entry";import {readShiftLeadWorkspace,projectShiftLeadWorkspace,projectStandbyShiftLeadWorkspace} from "./tos-shift-lead-workspace-model";
const scope:ShiftLeadEntryProof={userId:"u",staffMemberId:"s",centerId:"c",sessionId:"session",assignmentId:"a",workDate:"2026-12-28",handoffReady:true,handoffRecorded:false};
const board={staffMemberId:"s",centerId:"c",workDate:"2026-12-28",timekeepingSession:{id:"session",status:"OPEN",workDate:"2026-12-28"},briefing:null,acknowledgement:null,duties:[],gate:{action:"CHECK_OUT",mode:"ENFORCED",allowed:true,obligations:[],blockers:[],unavailableSources:[]},checkoutException:null} as StaffDutyBoard;
test("project actual duty only; no fake station totals or quote permission",()=>{const model=projectShiftLeadWorkspace(scope,board);assert(model);assert.equal(model.sections.overview.state,"available");assert.equal(model.sections.checks.state,"available");for(const sec of ["staff","classes","reception","customers","requests","incidents","quote"] as const)assert.equal(model.sections[sec].state,"unavailable");assert.deepEqual(model.ownDuties,[]);assert.equal(model.handoff.ready,true)});
test("handoff ready requires both own duty and Core leader gate",()=>{assert.equal(projectShiftLeadWorkspace({...scope,handoffReady:false},board)?.handoff.ready,false);const x={...board,gate:{...board.gate,unavailableSources:["MEDIA"]}};assert.equal(projectShiftLeadWorkspace(scope,x)?.handoff.ready,false);assert.deepEqual(projectShiftLeadWorkspace(scope,x)?.handoff.unavailableSources,["MEDIA"])});
test("changed staff, center, date, current session and missing session fail closed",()=>{for(const x of [{staffMemberId:"other"},{centerId:"other"},{workDate:"2026-12-29"},{timekeepingSession:null},{timekeepingSession:{id:"other",status:"OPEN",workDate:scope.workDate}}])assert.equal(projectShiftLeadWorkspace(scope,{...board,...x} as StaffDutyBoard),null)});
test("read only bound to authoritative date and Center; outage does not fabricate zero",async()=>{assert(await readShiftLeadWorkspace(scope,async(c,d)=>{assert.equal(c,scope.centerId);assert.equal(d,scope.workDate);return board}));assert.equal(await readShiftLeadWorkspace(scope,async()=>{throw Error("Core outage")}),null)});

test("standby grants navigation only; every section unavailable, no operational proof or fake counts",()=>{
 const access={userId:scope.userId,staffMemberId:scope.staffMemberId,centerId:scope.centerId,workDate:scope.workDate};
 const model=projectStandbyShiftLeadWorkspace(access);
 assert.equal(model.kind,"standby");assert.equal(model.scope,access);assert(!("sessionId" in model.scope));
 assert(model.ownDuties.length===0);assert.equal(model.handoff,null);assert.equal(model.summary,null);
 assert(Object.values(model.sections).every(s=>s.state==="unavailable"));
});
