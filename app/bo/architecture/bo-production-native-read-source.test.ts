import test from "node:test";
import assert from "node:assert/strict";
import {createBoProductionNativeReadSource} from "./bo-production-native-read-source";
import {WORKFORCE_READ_REVIEW_CENTER as center,workforceReviewFetch as fetchMock} from "./workforce-native-read-review-fixture";
test("PAP-1598 exact native read source reuses authorized adapters with synthetic transport", async()=>{
 for(const key of ["workforce-availability","workforce-assignments"]){
  const source=createBoProductionNativeReadSource(key,center,[center]);
  assert.equal(source.readOnly,true);
  assert.equal(source.allowStudentCreate,false);
  assert.deepEqual(Object.keys(source.modules),[key]);
  const rows=await source.load(key,fetchMock,{centerId:center});
  assert.equal(rows.length,3);
  assert.ok(rows.every(r=>r.centerId===center));
  let calls=0;
  const unexpected:typeof fetch=async()=>{calls++;throw Error("unexpected network");};
  for(const [k,c] of [[key,"foreign"],[key,""],["workforce-shift-plans",center]])await assert.rejects(source.load(k,unexpected,{centerId:c}),/BO_NATIVE_READ_SCOPE_DENIED/);
  assert.equal(calls,0);
 }
 assert.throws(()=>createBoProductionNativeReadSource("workforce-shift-plans",center,[center]),/BO_NATIVE_READ_SCOPE_DENIED/);
});
test("synthetic GET-only mock refuses live URLs, wrong Center, writes and unrelated paths",async()=>{
 for(const [path,method] of [["https://bo.pinohouse.art/api/bo/workforce/planning/bootstrap","GET"],["/api/bo/workforce/planning/bootstrap","POST"],["/api/bo/workforce/planning/global-weeks?centerId=foreign","GET"],["/api/bo/centers","GET"]]){
   await assert.rejects(fetchMock(path,{method,credentials:"same-origin"}),/MOCK_TRANSPORT_DENIED/);
 }
});

test("PAP-1598 local review Center is allowed only on exact opaque sandbox routes",async()=>{
 const {readFileSync}=await import("node:fs");
 const {runInNewContext}=await import("node:vm");
 const src=readFileSync("app/bo/components/registration/BoCenterSelection.tsx","utf8");
 const start=src.indexOf("if(typeof window",src.indexOf("export function BoLocalReviewCenter"));
 const end=src.indexOf('throw Error("Local review only");',start)+'throw Error("Local review only");'.length;
 assert.ok(start>=0&&end>start);
 const code=src.slice(start,end);
 const origin="http://desktop-isrdren:8800";
 const run=(url:string,id=center,opaqueOrigin="null")=>runInNewContext(code,{window:{},self:{origin:opaqueOrigin},location:new URL(url),center:{id},URLSearchParams});
 for(const path of ["/bo/workforce-availability","/bo/workforce-assignments"]){
  assert.doesNotThrow(()=>run(origin+path));
  for(const bad of [origin+path+"?centerId="+center,origin+path+"#x",origin+path+"/",origin+path+"/create","https://bo.pinohouse.art"+path])assert.throws(()=>run(bad),/Local review only/);
  assert.throws(()=>run(origin+path,"foreign"),/Local review only/);
  assert.throws(()=>run(origin+path,center,origin),/Local review only/);
 }
});

test("read-only pilot explicitly suppresses the assignment note sidecar without changing default Staging behavior",async()=>{
 const {readFileSync}=await import("node:fs");
 const {createElement}=await import("react");
 const {renderToStaticMarkup}=await import("react-dom/server");
 const {BoWorkforceAssignmentNoteEditor,BoWorkforceAssignmentReadOnlyContext}=await import("../components/registration/BoWorkforceAssignmentNoteEditor");
 const editor=createElement(BoWorkforceAssignmentNoteEditor,{record:{id:"mock-assignment",name:"Mock",centerId:center,termWeekId:"week-mock"},onSaved:()=>{}});
 assert.equal(renderToStaticMarkup(createElement(BoWorkforceAssignmentReadOnlyContext.Provider,{value:true},editor)),"");
 assert.match(renderToStaticMarkup(editor),/data-workforce-assignment-note-editor/);
 assert.match(renderToStaticMarkup(createElement(BoWorkforceAssignmentReadOnlyContext.Provider,{value:false},editor)),/data-workforce-assignment-note-editor/);
 const route=readFileSync("app/bo/architecture/BoWorkforceRoute.tsx","utf8");
 const preview=readFileSync("scripts/native-m1-local/workforce-native-read-entry.tsx","utf8");
 assert.match(route,/BoWorkforceAssignmentReadOnlyContext.Provider value=\{productionRead\}/);
 assert.match(preview,/BoWorkforceAssignmentReadOnlyContext.Provider value=\{true\}/);
 assert.doesNotMatch(readFileSync("app/bo/components/registration/BoRegistrationWorkspace.tsx","utf8"),/disableWorkforceAssignmentNoteEditor/);
});
