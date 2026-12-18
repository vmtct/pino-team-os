import test from "node:test";
import assert from "node:assert/strict";
import fs from "node:fs";
import {verifyBoRuntimeSurfaceOwnership} from "./verify-bo-runtime-surface-ownership.mjs";
const manifest="app/bo/architecture/bo-runtime-surface-ownership.json";
const ui="app/bo/subscriptions/BoSubscriptionsView.tsx";
const entry="app/bo/components/registration/BoRuntimeBoundary.tsx";
const middleware="middleware.ts";
const get=p=>fs.readFileSync(p,"utf8");
test("PAP-1050 every BO source/registry module must own a deterministic runtime surface",()=>{
 const r=verifyBoRuntimeSurfaceOwnership();
 assert.equal(r.ok,true,r.issues.join("; "));
 assert.ok(r.owned>=14);
});
test("new school module cannot silently fall back to a generic create UI",()=>{
 const m=JSON.parse(get(manifest));delete m.modules.subscriptions;
 const r=verifyBoRuntimeSurfaceOwnership(undefined,{[manifest]:JSON.stringify(m)});
 assert.equal(r.ok,false);assert.match(r.issues.join(","),/Unowned|no UI owner|New module/);
});
test("future source module must declare ownership before CI",()=>{
 const s=get("public/bo-authority-source/school-adapters.js");
 const r=verifyBoRuntimeSurfaceOwnership(undefined,{"public/bo-authority-source/school-adapters.js":s.replace("  subscriptions:{","  futurePilot:{label:'New',fields:[]},\n  subscriptions:{")});
 assert.equal(r.ok,false);assert.match(r.issues.join(","),/futurePilot/);
});
test("PAP-1853 Center-scoped native Subscription DSA is the sole admitted BO runtime owner",()=>{
 const m=JSON.parse(get(manifest)),e=get(entry);
 assert.equal(m.specialized.subscriptions.component,"app/bo/subscriptions/SubscriptionDirectoryDsa.tsx");
 assert.equal(m.specialized.subscriptions.deliveryState,"center-read-only");
 assert.equal(m.specialized.subscriptions.approvalIssue,"PAP-1334");
 assert.equal(m.specialized.subscriptions.guardKeeperIssue,"PAP-1853");
 assert.equal(verifyBoRuntimeSurfaceOwnership().ok,true);
 assert.match(e,/content=\{<SubscriptionDirectoryDsa \/>}/);
 assert.doesNotMatch(e,/<BoSubscriptionsView embedded \/>/);
});

test("PAP-1853 fail closed if native UI marker, Center adapter, or attestation is removed",()=>{
 const native="app/bo/subscriptions/SubscriptionDirectoryDsa.tsx";
 const adapter="lib/pap1334-native-subscription-read.ts";
 const original=get(native),client=get(adapter);
 for(const needle of ['data-bo-runtime-surface="subscription-center-read-only"',
  'data-pap1334-native-subscriptions="read-only"',"assertCenterDetail(","loadCenterSubscriptionDirectory(",
  "readSubscriptionCenterDetail(","BoDataTable","BoQuickView","DetailFrame"]){
  assert.ok(original.includes(needle),needle);
  const out=verifyBoRuntimeSurfaceOwnership(undefined,{[native]:original.replaceAll(needle,"REMOVED")});
  assert.equal(out.ok,false,needle);
 }
 for(const needle of ['"/api/bo/subscriptions/center-directory?"',"item.centerId!==centerId","row.centerId!==centerId"]){
  assert.ok(client.includes(needle),needle);
  assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[adapter]:client.replace(needle,"REMOVED")}).ok,false,needle);
 }
});

test("PAP-1853 old Subscription writer cannot remount or spoof approved read-only admission",()=>{
 const entrySource=get(entry),native="app/bo/subscriptions/SubscriptionDirectoryDsa.tsx",old="app/bo/subscriptions/BoSubscriptionsView.tsx";
 const variants=[
  entrySource.replace('content={<SubscriptionDirectoryDsa />}','content={<BoSubscriptionsView embedded />}'),
  entrySource.replace('content={<SubscriptionDirectoryDsa />}','content={<section role="status">hold</section>}'),
  entrySource+'<BoSubscriptionsView embedded />',
 ];
 for(const altered of variants){
  assert.notEqual(altered,entrySource);
  const v=verifyBoRuntimeSurfaceOwnership(undefined,{[entry]:altered});
  assert.ok(v.issues.some(x=>x.includes("only Center-authenticated")),JSON.stringify(v.issues));
 }
 const content=get(native),legacy=get(old);
 assert.ok(verifyBoRuntimeSurfaceOwnership(undefined,{[native]:content+'\\n<SubscriptionCreateDrawer />'}).issues.some(x=>x.includes("unsafe legacy")));
 assert.ok(verifyBoRuntimeSurfaceOwnership(undefined,{[old]:legacy.replace('data-bo-runtime-surface="subscriptions-core"','archive-removed')}).issues.some(x=>x.includes("historical")));
});

test("PAP-1882 sale admission is exact-task-only and cannot silently widen or remount legacy",()=>{
 const m=JSON.parse(get(manifest)),native="app/bo/subscriptions/SubscriptionDirectoryDsa.tsx";
 assert.equal(m.specialized.subscriptions.saleAdmission.task,"PAP-1882");
 assert.equal(m.specialized.subscriptions.saleAdmission.businessTask,"PAP-1350");
 assert.equal(verifyBoRuntimeSurfaceOwnership().ok,true);
 for(const mutate of [
   x=>{delete x.specialized.subscriptions.saleAdmission;},
   x=>{x.specialized.subscriptions.saleAdmission.task="PAP-UNKNOWN";},
   x=>{x.specialized.subscriptions.saleAdmission.mode="unscoped-sale";},
   x=>{x.specialized.subscriptions.saleAdmission.createComponent="app/bo/subscriptions/BoSubscriptionsView.tsx";},
   x=>{x.specialized.subscriptions.saleAdmission.payerReaderTask="PAP-UNKNOWN";},
 ]){
   const altered=structuredClone(m);mutate(altered);
   const out=verifyBoRuntimeSurfaceOwnership(undefined,{[manifest]:JSON.stringify(altered)});
   assert.equal(out.ok,false,JSON.stringify(out.issues));
 }
 const ui=get(native);
 const poisoned=[
   ui.replace('import {SubscriptionCreateDrawer} from "./SubscriptionCreateDrawer";','import {BoSubscriptionsView} from "./BoSubscriptionsView";'),
   ui+'\n<SubscriptionCreateDrawer />',
   ui+'\nboApi.createBillingSale({})',
   ui+'\nrenewSubscription(id)',
 ];
 for(const text of poisoned)assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[native]:text}).ok,false);
});
test("PAP-2789 native Sale catalog cannot revert to unscoped read or remove Center and stale-read proofs",()=>{
 const native="app/bo/subscriptions/SubscriptionDirectoryDsa.tsx",adapter="lib/pap1334-native-subscription-read.ts";
 const ui=get(native),client=get(adapter);
 assert.equal(verifyBoRuntimeSurfaceOwnership().ok,true);
 for(const needle of ["loadSubscriptionCreatePaths(centerId,ctl.signal)",
    "ctl.signal.aborted||createController.current!==ctl",
    "useEffect(()=>()=>createController.current?.abort(),[centerId])"]){
   assert.ok(ui.includes(needle),needle);
   assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[native]:ui.replace(needle,"REMOVED")}).ok,false,needle);
 }
 assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[native]:ui+"\nboApi.scopeCatalog()"}).ok,false);
 for(const needle of ['"/api/bo/delivery/bootstrap-state?centerId="+encodeURIComponent(centerId)',
    "centers.length!==1||centers[0]?.id!==centerId",
    "runningClasses.some(row=>row?.centerId!==centerId)",
    'if(signal.aborted)throw new Error("Center changed during catalog read")',
    "if(!response.ok||!payload?.data)","seen.has(path.id)"]){
   assert.ok(client.includes(needle),needle);
   assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[adapter]:client.replace(needle,"REMOVED")}).ok,false,needle);
 }
});
test("PAP-1882 disallows removing exact Center/Student/Payer readback proof",()=>{
 const createPath="app/bo/subscriptions/SubscriptionCreateDrawer.tsx";
 const helperPath="lib/pap1882-independent-sale.ts";
 const create=get(createPath),helper=get(helperPath);
 for(const needle of ["payerScope?.centerId===centerId",
    "payerScope.studentId===selected.id","eligibleSalePayers(centerId,selected.id,ctl.signal)",
    "boApi.createBillingSale(attempt.body,attempt.key)","readSubscriptionCenterDetail(sale.subscriptionId,attempt.centerId)","assertIndependentSaleReadback("]){
   assert.ok(create.includes(needle),needle);
   const out=verifyBoRuntimeSurfaceOwnership(undefined,{[createPath]:create.replace(needle,"REMOVED")});
   assert.equal(out.ok,false,needle);
 }
 for(const needle of ["/api/bo/billing/sales/eligible-payers?","actual.centerId !== expected.centerId",
    'actual.lifecycle !== "ACTIVE"']){
   assert.ok(helper.includes(needle),needle);
   assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[helperPath]:helper.replace(needle,"REMOVED")}).ok,false,needle);
 }
});
test("PAP-1853 exact Founder approval and keeper are necessary for native runtime ownership",()=>{
 const original=JSON.parse(get(manifest));
 for(const [field,value] of [["approvalIssue","PAP-9999"],["guardKeeperIssue",null],
  ["deliveryState","suspended"],["component","app/bo/subscriptions/BoSubscriptionsView.tsx"],
  ["legacyComponent","app/bo/subscriptions/SubscriptionDirectoryDsa.tsx"]]){
  const x=structuredClone(original);x.specialized.subscriptions[field]=value;
  const out=verifyBoRuntimeSurfaceOwnership(undefined,{[manifest]:JSON.stringify(x)});
  assert.equal(out.ok,false,field);
 }
 const withoutState=structuredClone(original);
 delete withoutState.specialized.subscriptions.deliveryState;
 const invalid=verifyBoRuntimeSurfaceOwnership(undefined,{[manifest]:JSON.stringify(withoutState)});
 assert.ok(invalid.issues.some(x=>x.includes("requires explicit")),JSON.stringify(invalid.issues));
});
test("staging legacy alias cannot point to another module or bypass canonical shell",()=>{
 const src=get(middleware);
 const r=verifyBoRuntimeSurfaceOwnership(undefined,{[middleware]:src.replace('target.searchParams.set("module", "subscriptions")','target.searchParams.set("module", "students")')});
 assert.equal(r.ok,false);
});
test("new module cannot opt out of special routing by claiming generic fallback",()=>{
 const manifest="app/bo/architecture/bo-runtime-surface-ownership.json";
 const m=JSON.parse(get(manifest));m.modules.futurePilot="generic";
 const source=get("public/bo-authority-source/school-adapters.js").replace("  subscriptions:{","  futurePilot:{label:'Future',fields:[]},\n  subscriptions:{");
 const out=verifyBoRuntimeSurfaceOwnership(undefined,{[manifest]:JSON.stringify(m),"public/bo-authority-source/school-adapters.js":source});
 assert.equal(out.ok,false);assert.match(out.issues.join(","),/generic UI owner forbidden/);
});test("canonical surface keeps S2 student search anchor",()=>{
 const p="app/bo/subscriptions/SubscriptionCreateDrawer.tsx",src=get(p);
 assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[p]:src.replace('id="subscription-create-student-search"','id="student-search-removed"')}).ok,false);
});


test("PAP-1089 sidebar must import the canonical legacy URL key list, not an ad hoc second list",()=>{
 const sidebar=get("lib/bo-sidebar-routes.ts");
 const contract=get("lib/bo-url-contract.ts");
 assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{
  "lib/bo-sidebar-routes.ts":sidebar.replace("BO_LEGACY_QUERY_MODULES;","[\"students\",\"subscriptions\"];"),
 }).ok,false);
 const withoutSubscriptions=contract.replace('"students", "classes", "subscriptions", "enrollments"', '"students", "classes", "enrollments"');
 assert.notEqual(withoutSubscriptions,contract,"Fixture must remove a real legacy key");
 const result=verifyBoRuntimeSurfaceOwnership(undefined,{"lib/bo-url-contract.ts":withoutSubscriptions});
 assert.equal(result.ok,false);
 assert.match(result.issues.join(","),/sidebar URL whitelist/);
});

test("PAP-1496 native Specialty tab cannot disappear or mount outside the exact attested admission",()=>{
 const m=JSON.parse(get(manifest)),native="app/bo/subscriptions/SubscriptionDirectoryDsa.tsx",source=get(native);
 assert.equal(m.specialized.subscriptions.specialtyAdmission.approvalIssue,"PAP-1783");
 assert.equal(verifyBoRuntimeSurfaceOwnership().ok,true);
 for(const change of [
   x=>{delete x.specialized.subscriptions.specialtyAdmission;},
   x=>{x.specialized.subscriptions.specialtyAdmission.approvalIssue="PAP-UNKNOWN";},
   x=>{x.specialized.subscriptions.specialtyAdmission.mode="unscoped";},
 ]){
   const altered=structuredClone(m);change(altered);
   assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[manifest]:JSON.stringify(altered)}).ok,false);
 }
 for(const altered of [
  source.replace('<BoSubscriptionSpecialtyTab key={detail.id+":"+centerId} subscriptionId={detail.id} centerId={centerId} centerReady={detail.row.centerId===centerId} linkedSpecialty={linkedSpecialty??runtimeLinked}/>','<p>Unconnected</p>'),
  source.replace('centerReady={detail.row.centerId===centerId}','centerReady={true}'),
  source.replace('linkedSpecialty={linkedSpecialty??runtimeLinked}','linkedSpecialty={undefined}'),
  source.replace('if(!detail||detail.row.centerId!==centerId)return undefined;','if(!detail)return undefined;'),
  source.replace('if(subject.subscriptionId!==detail.id||subject.centerId!==centerId||subject.pathProgramId!==pathProgramId)','if(subject.subscriptionId!==detail.id)'),
  source.replace('return openLinkedSpecialtyAdapter({...subject,pathLabel},signal,centerSource);','return unsafeAdapter(subject);'),
  source.replace('detailTab==="Chuyên đề" ?', 'detailTab==="Enrollment" ?'),
  source+'\n<BoSubscriptionSpecialtyTab />',
 ])assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[native]:altered}).ok,false);
 const client="lib/bo-subscription-specialty-client.ts",body=get(client);
 assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[client]:body.replace('"idempotency-key"','"removed"')}).ok,false);
});

// PAP-1352 admission does not inherit generic Subscription writer authority.
test("PAP-1352 exact Center-attested contract editor admission is required and non-transferable",()=>{
 const m=JSON.parse(get(manifest)),native="app/bo/subscriptions/SubscriptionDirectoryDsa.tsx";
 const panel="app/bo/subscriptions/BoSubscriptionContractFields.tsx",client="lib/bo-subscription-contractual-api.ts";
 assert.equal(m.specialized.subscriptions.contractEndAdmission.task,"PAP-1352");
 assert.equal(verifyBoRuntimeSurfaceOwnership().ok,true);
 for(const mutate of [
  x=>{delete x.specialized.subscriptions.contractEndAdmission;},
  x=>{x.specialized.subscriptions.contractEndAdmission.task="PAP-UNKNOWN";},
  x=>{x.specialized.subscriptions.contractEndAdmission.mode="unscoped";},
  x=>{x.specialized.subscriptions.contractEndAdmission.component="app/bo/subscriptions/BoSubscriptionsView.tsx";},
  x=>{x.specialized.subscriptions.contractEndAdmission.epic="PAP-1491";},
 ]){
  const altered=structuredClone(m);mutate(altered);
  assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[manifest]:JSON.stringify(altered)}).ok,false);
 }
 const source=get(native),component=get(panel),api=get(client);
 for(const altered of [
  source.replace("<BoSubscriptionContractFields","<UnapprovedFields"),
  source.replace("version:canonical.version","version:1"),
  source.replace('centerId={centerId} subscriptionId={detail.id} history={detailTab==="Lịch Sử"}','centerId={otherCenter} subscriptionId={detail.id} history={false}'),
  source+"\n<BoSubscriptionContractFields />",
 ])assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[native]:altered}).ok,false);
 for(const [needle,replacement] of [
  ["state.version===record.version","true"],
  ['field.key==="end"',"true"],
  ["assertContractEndReadback(current,receipt)","acceptWithoutReadback()"],
  ["editSubscriptionContractEnd(subscriptionId,centerId,exact.body,exact.key)","editWithoutFence()"],
  ["!history&&attested&&state.canEdit","true"],
  ["<PropertySections","<UnapprovedFields"],
 ]){
  assert.ok(component.includes(needle),needle);
  assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[panel]:component.replaceAll(needle,replacement)}).ok,false,needle);
 }
 assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[client]:api.replace('"idempotency-key":idempotencyKey','"removed":idempotencyKey')}).ok,false);
 assert.equal(verifyBoRuntimeSurfaceOwnership(undefined,{[panel]:component+"\nrenewSubscription(id)"}).ok,false);
});
