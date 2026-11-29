import test from "node:test";
import assert from "node:assert/strict";
import {resolveTosVNextStaticPath as resolve, tosVNextTabPath as tabPath, TOS_VNEXT_DEFAULT_PATH} from "./tos-vnext-pathnames";

test("Home and six app root aliases resolve to a single canonical pathname", () => {
  assert.deepEqual(resolve("/tos"), {path:"/tos", app:"home", tab:null});
  assert.equal(Object.keys(TOS_VNEXT_DEFAULT_PATH).length, 6);
  for (const [app, path] of Object.entries(TOS_VNEXT_DEFAULT_PATH)) {
    assert.equal(resolve("/tos/"+app)?.path, path);
    assert.equal(resolve(path)?.app, app);
  }
});
test("Ca Lam four real tab states round trip without a query selector", () => {
  const cases = [
    ["today","today"],["calendar","schedule"],["hours","history"],["pay","income"],
  ] as const;
  for (const [tab, slug] of cases) {
    const path = "/tos/shift/"+slug;
    assert.equal(tabPath("shift",tab),path);
    assert.deepEqual(resolve(path),{path,app:"shift",tab});
  }
});
test("Other existing static tabs round trip; record routes remain unadmitted", () => {
  for (const tab of ["overview","arrivals","pinoria"] as const)
    assert.equal(resolve(tabPath("reception",tab)!)?.tab,tab);
  for (const tab of ["overview","pinoria","students","devices","tv"] as const)
    assert.equal(resolve(tabPath("station",tab)!)?.tab,tab);
  for (const tab of ["progress","certificates"] as const)
    assert.equal(resolve(tabPath("training",tab)!)?.tab,tab);
  assert.equal(tabPath("classroom",null),"/tos/classroom");
  assert.equal(tabPath("shift-lead",null),"/tos/shift-lead");
  assert.equal(resolve("/tos/classroom/01a208c1-8909-7aee-891b-109558e986f9/students"),null);
});
test("Exact pathname parser fails closed for unknown and ambiguous inputs", () => {
  for (const path of ["","/","/tos-v4","/tos/","/tos/SHIFT","//tos/shift/today","/tos/shift/today/","/tos/shift/today?cameraReview=1","/tos/shift/today#camera","/tos/shift/%74oday","/tos/shift/../training/progress","/tos/shift\\today","/tos/shift/arrivals","/tos/reception/history","/tos/classroom/PAYROLL-CAMERA-MOCK-001","https://tos.staging.pinohouse.art/tos","/tos/__proto__","/tos/constructor"])
    assert.equal(resolve(path),null,path);
});
test("Returned route cannot mutate the registry", () => {
  const route=resolve("/tos/shift/today")!;
  Object.assign(route,{app:"home"});
  assert.equal(resolve("/tos/shift/today")?.app,"shift");
});
