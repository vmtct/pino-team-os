import test from "node:test";
import assert from "node:assert/strict";
import {readFileSync} from "node:fs";
import vm from "node:vm";

test("local BO Center guard admits exact bypass subject and only canonical synthetic context",()=>{
 const source=readFileSync("app/bo/components/registration/BoCenterSelection.tsx","utf8");
 const guard=source.split("export function BoLocalReviewCenter")[1]?.split("return <Context.Provider")[0]??"";
 const statement=guard.slice(guard.indexOf("if(typeof window"),guard.indexOf('throw Error("Local review only");')+'throw Error("Local review only");'.length);
 assert.ok(statement.startsWith("if(typeof window"));
 const centerId="00000000-0000-7000-8000-000000000002",origin="http://desktop-isrdren:8800",route="/bo/opening-evidence/class/00000000-0000-7000-8000-000000000006";
 const run=(url:string,id=centerId,sandbox="null")=>vm.runInNewContext(statement,{window:{},self:{origin:sandbox},location:new URL(url),center:{id},URLSearchParams});
 assert.doesNotThrow(()=>run(origin+route+"?centerId="+centerId));
 assert.doesNotThrow(()=>run(origin+route+"?centerId="+centerId+"&tab=history"));
 assert.doesNotThrow(()=>run(origin+route.replace("000006","000001")));
 for(const url of [origin+route,origin+route+"?centerId=foreign",origin+route+"?centerId="+centerId+"&centerId="+centerId,origin+route.replace("000006","000007")+"?centerId="+centerId,"https://bo.staging.pinohouse.art"+route+"?centerId="+centerId])assert.throws(()=>run(url),/Local review only/);
 assert.throws(()=>run(origin+route+"?centerId="+centerId,"foreign"),/Local review only/);
 assert.throws(()=>run(origin+route+"?centerId="+centerId,centerId,origin),/Local review only/);
});
