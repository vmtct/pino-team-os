import test from "node:test";
import assert from "node:assert/strict";
import {missionTagRequestKey} from "./mission-tag-request-key";
const rand="01900000-0000-4abc-8def-000000000001";
test("native request key uses exact UUIDv7 timestamp and CSPRNG variant",()=>{assert.equal(missionTagRequestKey(0x019abc123456,rand),"019abc12-3456-7abc-8def-000000000001")});
test("malformed entropy/time rejected rather than producing invalid idempotency key",()=>{for(const n of [-1,0.1,0x1000000000000])assert.throws(()=>missionTagRequestKey(n,rand));assert.throws(()=>missionTagRequestKey(1,"bad"))});

import {TddRegistry} from "@/lib/workspace-schema";
import {missionTagDefinition} from "./mission-tag-tdd-projection";
test("expanded native Mission schema passes canonical registry validation",()=>{const r=new TddRegistry();const s=r.register({...missionTagDefinition,data:{id:"isolated-test-only",list:async()=>({rows:[],total:0}),detail:async()=>null}});assert.equal(s.key,"missions");assert.equal(s.fields.at(-1)?.key,"tagIds")});
