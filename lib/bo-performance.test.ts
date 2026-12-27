import test from "node:test";
import assert from "node:assert/strict";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { createRequire } from "node:module";
import { BoTablePending } from "../app/bo/components/registration/BoTablePending";
import { scopedLearnerFetcher } from "../app/bo/components/registration/BoScopedLearnerRead";
import { surfaceSession } from "./workspace-adapters/session";

const center = "0199f001-0000-7000-8000-000000000001";
const response = (data: unknown) => Response.json({ data });
const {load} = createRequire(import.meta.url)("../public/bo-authority-source/school-adapters.js");

test("BO scoped directory reads 150 records once and preserves the 201st across pages", async () => {
  for (const size of [150, 200, 201]) {
    const source = Array.from({length:size}, (_,i) => ({
      id: "0199f001-0000-7000-8000-" + String(1000-i).padStart(12,"0"),
      displayName:"Synthetic", activePaths:[], status:"ACTIVE", birthYear:2020, houseMember:false
    }));
    let calls = 0;
    const read = scopedLearnerFetcher(async input => {
      const params = new URL(String(input),"https://bo.invalid").searchParams;
      assert.equal(params.get("centerId"),center);
      assert.equal(params.get("limit"),"200");
      assert.equal(params.get("beforeStudentId"),calls ? source[199]!.id : null);
      const start = calls++ * 200;
      return response(source.slice(start,start+200));
    },center);
    const result = await load("students",read,{centerId:center, studentPageSize:"200"});
    assert.equal(result.length,size);
    assert.equal(calls,size < 200 ? 1 : 2);
    assert.equal(result.at(-1).id,source.at(-1)!.id);
  }
});

test("BO session waits for both checks, never reuses a previous proof and revokes on Center loss",async()=>{
  const calls:string[]=[];
  let release!:()=>void;
  const wait = new Promise<void>(resolve=>{release=resolve;});
  let granted=true;
  const session=surfaceSession("BO","https://bo.staging.pinohouse.art",async input=>{
    const path = new URL(input instanceof Request ? input.url : String(input),"https://bo.staging.pinohouse.art").pathname;
    calls.push(path);
    if(path.endsWith("/context")){
      await wait;
      return response({surface:"BO",entitled:true,userId:"synthetic",permissionKeys:["team.bo.access"]});
    }
    return response(granted ? [{id:center}] : []);
  },{id:center,source:"centers"});
  const signal=new AbortController().signal;
  const pending=session.refresh(signal);
  await Promise.resolve();
  assert.deepEqual(calls,["/api/bo/context","/api/bo/centers"]);
  assert.equal(session.context.authorize("team.bo.access"),false);
  release();
  await pending;
  assert.equal(session.context.authorize("team.bo.access"),true);
  granted=false;
  await assert.rejects(session.refresh(signal));
  assert.equal(calls.length,4);
  assert.equal(session.context.authorize("team.bo.access"),false);
  session.dispose();
});

test("BO placeholder exposes waiting state without synthetic rows or actions",()=>{
  const html=renderToStaticMarkup(createElement(BoTablePending));
  assert.match(html,/aria-busy="true"/);
  assert.match(html,/role="status"/);
  assert.doesNotMatch(html,/<(td|tr|button|input)\b/);
});
