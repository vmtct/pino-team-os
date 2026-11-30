import {test} from "node:test";
import assert from "node:assert/strict";
import {parseClassOpening,readClassOpening,confirmClassOpening,appendClassOpening,classOpeningPhoto,newOpeningRequestKey,classOpeningAdmission,classOpeningAdmissionKey,parseChecklistClassOpening,readChecklistClassOpening,confirmChecklistClassOpening,appendChecklistClassOpening,parseClassOpeningForPresentation,readClassOpeningForPresentation,presentChecklistClassOpening} from "./tos-class-opening-client";
const id=(n:number)=>"00000000-0000-7000-8000-"+String(n).padStart(12,"0");
const scope={centerId:id(1),runningClassId:id(2),localDate:"2026-11-14"};
const at="2026-11-14T01:00:00.000Z";
const receipt={kind:"CLASS_FIRST_OPENED",source:"DELIVERY_COMMITTED_OPEN",receiptId:id(3),...scope,
  occurrenceKey:scope.runningClassId+":"+scope.localDate,openedAt:at};
const first={eventId:id(4),roundId:id(4),version:1,kind:"SUBMISSION",actorLegalFullName:null,occurredAt:at,
  privateAssetId:id(5),verdict:null,reason:null};
const review={eventId:id(6),roundId:id(4),version:2,kind:"REVIEW",actorLegalFullName:"Nguyễn Văn A",occurredAt:at,
  privateAssetId:null,verdict:"REJECTED",reason:"Ảnh chưa đủ sáng"};
const opened={...scope,state:"OPENED",receipt,canConfirm:false,canAppend:true,openedByLegalFullName:null,history:[first,review]};
const notOpened={...scope,state:"NOT_OPENED",receipt:null,history:[],canConfirm:true,canAppend:false};
const data="data:image/jpeg;base64,/9j/4A==";
void test("PAP-1991 server OPEN and immutable rejected history, no speculative names",()=>{
  assert.deepEqual(parseClassOpening(notOpened,scope),{opening:null,canConfirm:true});
  const snapshot=parseClassOpening(opened,scope);
  assert.equal(snapshot.opening?.receiptId,receipt.receiptId);
  assert.equal(snapshot.opening?.openedBy,"—");
  assert.equal(snapshot.opening?.rounds?.[0]?.status,"REJECTED");
  assert.throws(()=>parseClassOpening({...opened,receipt:{...receipt,centerId:id(9)}},scope),/không hợp lệ/);
  assert.throws(()=>parseClassOpening({...opened,history:[first,{...review,roundId:id(9)}]},scope),/không hợp lệ/);
  assert.throws(()=>parseClassOpening({...opened,history:[first,{...first,version:2}]},scope),/không hợp lệ/);
});
void test("PAP-1991 confirm, append CAS and private photo use exact scoped Core response",async t=>{
  const corrected={...opened,history:[first,review,{...first,eventId:id(7),roundId:id(7),privateAssetId:id(8),version:3}]};
  const responses=[notOpened,opened,corrected,{mimeType:"image/jpeg",base64:"/9j/4A=="}];
  const calls:Array<{url:string;init?:RequestInit}>=[];
  t.mock.method(globalThis,"fetch",(url:string,init?:RequestInit)=>{
    calls.push({url,...(init?{init}:{})});return Promise.resolve(new Response(JSON.stringify({data:responses.shift()}),{status:200}));
  });
  assert.equal((await readClassOpening(scope)).canConfirm,true);
  const openedRecord=(await confirmClassOpening(scope,data)).opening;
  assert.ok(openedRecord);
  const key=newOpeningRequestKey();
  const final=await appendClassOpening(scope,openedRecord,data,key);
  assert.equal(final.opening?.rounds?.at(-1)?.status,"PENDING");
  assert.equal(final.opening?.version,3);
  assert.deepEqual(JSON.parse(String(calls[2]?.init?.body)),{...scope,openingReceiptId:receipt.receiptId,expectedVersion:2,requestKey:key,
    photo:{mimeType:"image/jpeg",base64:"/9j/4A=="}});
  assert.equal(await classOpeningPhoto(scope,receipt.receiptId,id(8)),data);
});
void test("PAP-1991 denial and mismatched write readback fail closed",async t=>{
  const replies=[new Response("{}",{status:403}),new Response(JSON.stringify({data:notOpened})),new Response(JSON.stringify({data:{...opened,centerId:id(9)}}))];
  t.mock.method(globalThis,"fetch",()=>Promise.resolve(replies.shift()!));
  await assert.rejects(readClassOpening(scope),/chưa có quyền/);
  await assert.rejects(confirmClassOpening(scope,data),/không hợp lệ/);
  await assert.rejects(confirmClassOpening(scope,data),/không hợp lệ/);
});

void test("PAP-1991 correction sends and reads all photos and note in one version",async t=>{
 const corrected={...opened,history:[first,review,{...first,eventId:id(7),roundId:id(7),privateAssetId:id(8),privateAssetIds:[id(8),id(9)],note:"Bổ sung góc bàn",version:3}]};
 const calls:RequestInit[]=[];
 t.mock.method(globalThis,"fetch",(_url:string,init:RequestInit)=>{calls.push(init);return Promise.resolve(new Response(JSON.stringify({data:corrected})));});
 const record=parseClassOpening(opened,scope).opening!;
 const result=await appendClassOpening(scope,record,[data,data],newOpeningRequestKey(),"Bổ sung góc bàn");
 const round=result.opening?.rounds?.at(-1);
 assert.equal(round?.photos.length,2);assert.equal(round?.note,"Bổ sung góc bàn");assert.equal(result.opening?.version,3);
 const body=JSON.parse(String(calls[0]?.body));
 assert.equal(body.photos.length,2);assert.equal(body.note,"Bổ sung góc bàn");assert.equal(body.expectedVersion,2);
 assert.throws(()=>parseClassOpening({...corrected,history:[first,review,{...corrected.history[2],privateAssetIds:[id(8),id(5)]}]},scope),/không hợp lệ/);
});

void test("PAP-2156 second class cannot borrow first class admission; denial and retry remain fail closed",async t=>{
 const second={...scope,runningClassId:id(10)},one=classOpeningAdmissionKey(scope),two=classOpeningAdmissionKey(second);
 const firstSnapshot=parseClassOpening(opened,scope);
 assert.equal(classOpeningAdmission({key:one,state:"ready",snapshot:firstSnapshot},two).snapshot,null);
 assert.equal(classOpeningAdmission({key:two,state:"loading"},two).retry,false);
 const responses=[{...notOpened,...second,canConfirm:false},{...notOpened,...second,canConfirm:true}];
 t.mock.method(globalThis,"fetch",(_url:string)=>Promise.resolve(new Response(JSON.stringify({data:responses.shift()}))));
 const denied=classOpeningAdmission({key:two,state:"ready",snapshot:await readClassOpening(second)},two);
 assert.equal(denied.snapshot?.canConfirm,false);assert.equal(denied.retry,true);assert.match(denied.message,/chưa đủ điều kiện/i);
 const failed=classOpeningAdmission({key:two,state:"error",message:"Bạn chưa có quyền thao tác mở lớp."},two);
 assert.equal(failed.snapshot,null);assert.equal(failed.retry,true);
 const ready=classOpeningAdmission({key:two,state:"ready",snapshot:await readClassOpening(second)},two);
 assert.equal(ready.snapshot?.canConfirm,true);assert.equal(ready.message,"");
 assert.equal(classOpeningAdmission({key:two,state:"ready",snapshot:ready.snapshot!},classOpeningAdmissionKey({...second,localDate:"2026-11-15"})).snapshot,null);
});

void test("PAP-2156 only typed authorized denial reasons map to specific copy on GET and POST",async t=>{
 const payload=(reason:string,code="ACCESS_PERMISSION_DENIED")=>new Response(JSON.stringify({error:{code,details:{openingDenialReason:reason},message:"private raw message"}}),{status:403});
 const replies=[payload("CLASS_OPENING_NOT_ASSIGNED"),payload("CLASS_OPENING_SHIFT_COVERAGE"),payload("UNKNOWN"),payload("CLASS_OPENING_NOT_ASSIGNED","ACCESS_SURFACE_DENIED"),new Response("bad json",{status:403})];
 t.mock.method(globalThis,"fetch",()=>Promise.resolve(replies.shift()!));
 await assert.rejects(readClassOpening(scope),/chưa được phân công phụ trách lớp này/);
 await assert.rejects(confirmClassOpening(scope,data),/không bao phủ toàn bộ giờ học/);
 for(let i=0;i<3;i++)await assert.rejects(readClassOpening(scope),/Bạn chưa có quyền mở lớp/);
});

void test("PAP-2439 TOS accepts real zero-photo CHECK opening without permitting fake or later empty rounds",()=>{
 const zero={...first,privateAssetId:null,privateAssetIds:[]};
 const item={itemId:id(80),itemVersion:1,label:"Desk",mode:"CHECK",checked:true,privateAssetId:null};
 const original={kind:"CHECKLIST",openingReceiptId:receipt.receiptId,...scope,openedAt:at,roundId:zero.roundId,runningClassVersion:1,assignmentVersion:1,items:[item]};
 const head={eventId:zero.eventId,roundId:zero.roundId,version:1,kind:"SUBMISSION",occurredAt:at,staffId:id(81),userId:null,note:"",items:[]};
 const checklist={kind:"CHECKLIST",original,version:1,history:[head]};
 const value={...opened,canAppend:false,history:[zero],checklist};
 const snapshot=parseClassOpening(value,scope);
 assert.equal(snapshot.opening?.receiptId,receipt.receiptId);
 assert.deepEqual(snapshot.opening?.rounds?.[0]?.photos,[]);
 assert.equal(snapshot.opening?.canAppend,false);
 const reviewed=parseClassOpening({...value,history:[zero,review],checklist:{...checklist,version:2,history:[head,review]}},scope);
 assert.equal(reviewed.opening?.rounds?.[0]?.status,"REJECTED");
 for(const bad of [null,{...checklist,original:{...original,runningClassId:id(90)}},{...checklist,original:{...original,items:[{...item,mode:"CHECK_PHOTO"}]}},{...checklist,original:{...original,items:[{...item,checked:false}]}},{...checklist,original:{...original,items:[item,item]}}]){
  assert.throws(()=>parseClassOpening({...value,checklist:bad},scope),/không hợp lệ/);
 }
 assert.throws(()=>parseClassOpening({...value,canAppend:true},scope),/không hợp lệ/);
 const later={...zero,eventId:id(92),roundId:id(92),version:3};
 assert.throws(()=>parseClassOpening({...value,history:[zero,review,later],checklist:{...checklist,version:3,history:[head,review,later]}},scope),/không hợp lệ/);
});

function checklistResponse(requirements:readonly {itemId:string;itemVersion:number;label:string;mode:"CHECK"|"CHECK_PHOTO"}[],assignmentVersion=1){
 const fingerprint=JSON.stringify([scope.centerId,scope.runningClassId,scope.localDate,1,assignmentVersion,requirements.map(i=>[i.itemId,i.itemVersion,i.label,i.mode])]);
 return {...notOpened,checklist:null,requirements:{...scope,occurrenceKey:receipt.occurrenceKey,runningClassVersion:1,assignmentVersion,requirements,fingerprint}};
}
function checklistOpened(requirements:readonly {itemId:string;itemVersion:number;label:string;mode:"CHECK"|"CHECK_PHOTO"}[],assignmentVersion=1){
 const items=requirements.map((i,n)=>({...i,checked:true,privateAssetId:i.mode==="CHECK_PHOTO"?id(100+n):null}));
 const photos=items.flatMap(i=>i.privateAssetId?[i.privateAssetId]:[]);
 const original={kind:"CHECKLIST",openingReceiptId:receipt.receiptId,...scope,openedAt:at,roundId:first.roundId,runningClassVersion:1,assignmentVersion,items};
 const head={eventId:first.eventId,roundId:first.roundId,version:1,kind:"SUBMISSION",occurredAt:at,staffId:id(80),userId:null,note:"",items:items.filter(i=>i.privateAssetId).map(i=>({itemId:i.itemId,itemVersion:i.itemVersion,privateAssetId:i.privateAssetId}))};
 return {...opened,canAppend:photos.length>0,history:[{...first,privateAssetId:photos[0]??null,privateAssetIds:photos,note:""}],requirements:null,checklist:{kind:"CHECKLIST",original,version:1,history:[head]}};
}
void test("PAP-2439 strict requirements and zero/mixed photo OPEN readback use exact Core fingerprint",async t=>{
 const reqs=[{itemId:id(81),itemVersion:2,label:"Desk",mode:"CHECK" as const},{itemId:id(82),itemVersion:1,label:"Tools",mode:"CHECK_PHOTO" as const}];
 const replies=[checklistResponse(reqs),checklistOpened(reqs),checklistResponse([],0),checklistOpened([],0)];
 const calls:Array<{url:string;init?:RequestInit}>=[];
 t.mock.method(globalThis,"fetch",(url:string,init?:RequestInit)=>{calls.push({url,init});return Promise.resolve(new Response(JSON.stringify({data:replies.shift()})));});
 const prior=await readChecklistClassOpening(scope);
 assert.equal(prior.requirements?.requirements.length,2);
 const confirmed=await confirmChecklistClassOpening(scope,prior,[{itemId:reqs[1]!.itemId,checked:true,photo:data},{itemId:reqs[0]!.itemId,checked:true}]);
 assert.equal(confirmed.opening?.receiptId,receipt.receiptId);assert.equal(confirmed.checklist?.items[1]?.privateAssetId,id(101));
 assert.deepEqual(JSON.parse(String(calls[1]?.init?.body)),{...scope,fingerprint:prior.requirements?.fingerprint,answers:[{itemId:reqs[0]!.itemId,checked:true},{itemId:reqs[1]!.itemId,checked:true,photo:{mimeType:"image/jpeg",base64:"/9j/4A=="}}]});
 const empty=await readChecklistClassOpening(scope);
 assert.equal(empty.requirements?.assignmentVersion,0);
 const noPhoto=await confirmChecklistClassOpening(scope,empty,[]);
 assert.deepEqual(noPhoto.opening?.rounds?.[0]?.photos,[]);assert.deepEqual(noPhoto.checklist?.items,[]);
 assert.deepEqual(JSON.parse(String(calls[3]?.init?.body)),{...scope,fingerprint:empty.requirements?.fingerprint,answers:[]});
});
void test("PAP-2439 fails closed on foreign/stale requirement and forged initial photo binding",()=>{
 const reqs=[{itemId:id(81),itemVersion:1,label:"Tools",mode:"CHECK_PHOTO" as const}],before=checklistResponse(reqs),after=checklistOpened(reqs);
 assert.throws(()=>parseChecklistClassOpening(notOpened,scope),/CHECKLIST_OPENING_UNVERIFIED/);
 for(const requirements of [null,{...before.requirements,centerId:id(99)},{...before.requirements,fingerprint:"stale"},{...before.requirements,assignmentVersion:0},{...before.requirements,requirements:[reqs[0],reqs[0]]}]){
  assert.throws(()=>parseChecklistClassOpening({...before,requirements},scope),/CHECKLIST_OPENING_UNVERIFIED/);
 }
 assert.throws(()=>parseChecklistClassOpening({...after,checklist:{...after.checklist,original:{...after.checklist.original,items:[{...after.checklist.original.items[0],privateAssetId:id(99)}]}}},scope),/CHECKLIST_OPENING_UNVERIFIED/);
 assert.throws(()=>parseChecklistClassOpening({...after,checklist:{...after.checklist,history:[{...after.checklist.history[0],items:[]}] }},scope),/CHECKLIST_OPENING_UNVERIFIED/);
});
void test("PAP-2439 malformed answers never reach network and legacy receipt cannot prove new confirm",async t=>{
 const reqs=[{itemId:id(81),itemVersion:1,label:"Desk",mode:"CHECK" as const}],prior=parseChecklistClassOpening(checklistResponse(reqs),scope);
 let calls=0;
 const responses=[new Response(JSON.stringify({data:{...opened,requirements:null,checklist:null}})),new Response("{}",{status:403})];
 t.mock.method(globalThis,"fetch",()=>{calls++;return Promise.resolve(responses.shift()!);});
 for(const answers of [[],[{itemId:id(99),checked:true}],[{itemId:id(81),checked:false}],[{itemId:id(81),checked:true,photo:data}],[{itemId:id(81),checked:true},{itemId:id(81),checked:true}]]){
  await assert.rejects(confirmChecklistClassOpening(scope,prior,answers),/CHECKLIST_OPENING_UNVERIFIED/);
 }
 assert.equal(calls,0);
 await assert.rejects(confirmChecklistClassOpening(scope,prior,[{itemId:id(81),checked:true}]),/CHECKLIST_OPENING_UNVERIFIED/);
 await assert.rejects(confirmChecklistClassOpening(scope,prior,[{itemId:id(81),checked:true}]),/chưa có quyền/);
 assert.equal(calls,2);
});

void test("PAP-2439 item correction preserves immutable history and verifies exact next event including replay",async t=>{
 const reqs=[{itemId:id(81),itemVersion:1,label:"Desk",mode:"CHECK" as const},{itemId:id(82),itemVersion:2,label:"Tools",mode:"CHECK_PHOTO" as const},{itemId:id(83),itemVersion:3,label:"Window",mode:"CHECK_PHOTO" as const}];
 const initial=checklistOpened(reqs),firstRound=initial.history[0]!;
 const reviewed={...initial,history:[firstRound,{...review,privateAssetIds:[],note:""}],checklist:{...initial.checklist,version:2,history:[...initial.checklist.history,{eventId:review.eventId,roundId:review.roundId,version:2,occurredAt:at,staffId:id(90),userId:null,kind:"REVIEW",verdict:"REJECTED",reason:review.reason}]}};
 const prior=parseChecklistClassOpening(reviewed,scope);
 const append={...firstRound,eventId:id(91),roundId:id(91),version:3,privateAssetId:id(110),privateAssetIds:[id(110),id(111)],note:"new photos"};
 const event={eventId:append.eventId,roundId:append.roundId,version:3,occurredAt:at,staffId:id(80),userId:null,kind:"SUBMISSION",note:"new photos",items:[{itemId:id(82),itemVersion:2,privateAssetId:id(110)},{itemId:id(83),itemVersion:3,privateAssetId:id(111)}]};
 const corrected={...reviewed,history:[...reviewed.history,append],checklist:{...reviewed.checklist,version:3,history:[...reviewed.checklist.history,event]}};
 const approved={...review,eventId:id(92),roundId:append.roundId,version:4,verdict:"APPROVED",reason:"",privateAssetIds:[],note:""};
 const approvedEvent={eventId:approved.eventId,roundId:approved.roundId,version:4,occurredAt:at,staffId:id(90),userId:null,kind:"REVIEW",verdict:"APPROVED",reason:""};
 const advanced={...corrected,history:[...corrected.history,approved],checklist:{...corrected.checklist,version:4,history:[...corrected.checklist.history,approvedEvent]}};
 const calls:Array<{url:string;init?:RequestInit}>=[],replies=[corrected,advanced];
 t.mock.method(globalThis,"fetch",(url:string,init?:RequestInit)=>{calls.push({url,init});return Promise.resolve(new Response(JSON.stringify({data:replies.shift()})));});
 const selected=[{itemId:id(83),itemVersion:3,photo:data},{itemId:id(82),itemVersion:2,photo:data}],key=newOpeningRequestKey();
 const saved=await appendChecklistClassOpening(scope,prior,selected,key," new photos ");
 assert.equal(saved.checklist?.version,3);assert.deepEqual(saved.checklist?.history.at(-1)?.kind,"SUBMISSION");
 assert.deepEqual(JSON.parse(String(calls[0]?.init?.body)),{...scope,openingReceiptId:receipt.receiptId,expectedVersion:2,requestKey:key,itemPhotos:[{itemId:id(82),itemVersion:2,photo:{mimeType:"image/jpeg",base64:"/9j/4A=="}},{itemId:id(83),itemVersion:3,photo:{mimeType:"image/jpeg",base64:"/9j/4A=="}}],note:"new photos"});
 assert.equal(calls[0]?.url,"/api/workforce/class-opening/append");
 const replayed=await appendChecklistClassOpening(scope,prior,selected,key,"new photos");
 assert.equal(replayed.checklist?.version,4);assert.deepEqual(calls[1]?.init?.body,calls[0]?.init?.body);
 for(const wrong of [[],[{itemId:id(81),itemVersion:1,photo:data}],[{itemId:id(82),itemVersion:1,photo:data}],[{itemId:id(99),itemVersion:1,photo:data}],[selected[0]!,selected[0]!]]){
  await assert.rejects(appendChecklistClassOpening(scope,prior,wrong,key),/CHECKLIST_OPENING_UNVERIFIED/);
 }
 assert.equal(calls.length,2);
 assert.throws(()=>parseChecklistClassOpening({...corrected,checklist:{...corrected.checklist,history:[...reviewed.checklist.history,{...event,items:[event.items[1],event.items[0]]}]}},scope),/CHECKLIST_OPENING_UNVERIFIED/);
 assert.throws(()=>parseChecklistClassOpening({...corrected,checklist:{...corrected.checklist,history:[...reviewed.checklist.history,{...event,note:"different"}]}},scope),/CHECKLIST_OPENING_UNVERIFIED/);
 assert.throws(()=>parseChecklistClassOpening({...reviewed,checklist:{...reviewed.checklist,history:[reviewed.checklist.history[0],{...reviewed.checklist.history[1],staffId:id(80)}]}},scope),/CHECKLIST_OPENING_UNVERIFIED/);
});
void test("PAP-2439 correction readback rejects different valid item and rewritten prefix",async t=>{
 const reqs=[{itemId:id(82),itemVersion:2,label:"Tools",mode:"CHECK_PHOTO" as const},{itemId:id(83),itemVersion:3,label:"Window",mode:"CHECK_PHOTO" as const}];
 const initial=checklistOpened(reqs),prior=parseChecklistClassOpening(initial,scope);
 const later={...initial.history[0]!,eventId:id(93),roundId:id(93),version:2,privateAssetId:id(113),privateAssetIds:[id(113)],note:""};
 const mapped={eventId:later.eventId,roundId:later.roundId,version:2,occurredAt:at,staffId:id(80),userId:null,kind:"SUBMISSION",note:"",items:[{itemId:id(83),itemVersion:3,privateAssetId:id(113)}]};
 const other={...initial,history:[...initial.history,later],checklist:{...initial.checklist,version:2,history:[...initial.checklist.history,mapped]}};
 const differentOriginal=checklistOpened([{...reqs[0]!,label:"Other"},reqs[1]!]);
 const rewritten={...other,history:[...differentOriginal.history,later],checklist:{...other.checklist,original:differentOriginal.checklist.original,history:[...differentOriginal.checklist.history,mapped]}};
 const replies=[other,rewritten];
 t.mock.method(globalThis,"fetch",()=>Promise.resolve(new Response(JSON.stringify({data:replies.shift()}))));
 await assert.rejects(appendChecklistClassOpening(scope,prior,[{itemId:id(82),itemVersion:2,photo:data}],newOpeningRequestKey()),/CHECKLIST_OPENING_UNVERIFIED/);
 await assert.rejects(appendChecklistClassOpening(scope,prior,[{itemId:id(83),itemVersion:3,photo:data}],newOpeningRequestKey()),/CHECKLIST_OPENING_UNVERIFIED/);
});

void test("PAP-2439 runtime presentation selects only a complete verified new contract and preserves true legacy",async t=>{
 const reqs=[{itemId:id(81),itemVersion:1,label:"Desk",mode:"CHECK" as const},{itemId:id(82),itemVersion:2,label:"Tools",mode:"CHECK_PHOTO" as const}];
 assert.deepEqual(parseClassOpeningForPresentation(notOpened,scope),parseClassOpening(notOpened,scope));
 const ready=checklistResponse(reqs),prior=parseClassOpeningForPresentation(ready,scope);
 assert.equal(prior.checklistContract?.requirements?.fingerprint,ready.requirements.fingerprint);
 assert.equal(prior.opening,null);
 const saved=checklistOpened(reqs);
 const projected=parseClassOpeningForPresentation(saved,scope);
 assert.equal(projected.opening?.rounds?.[0]?.photos[0]?.fileName,"Tools");
 assert.equal(projected.checklistContract?.checklist?.items.length,2);
 assert.deepEqual(projected,presentChecklistClassOpening(scope,parseChecklistClassOpening(saved,scope)));
 const oldReceipt=parseClassOpeningForPresentation({...opened,requirements:null,checklist:null},scope);
 assert.equal(oldReceipt.checklistContract?.checklist,null);assert.equal(oldReceipt.opening?.rounds?.[0]?.photos[0]?.fileName,"Ảnh setup");
 for(const invalid of [{...notOpened,requirements:ready.requirements},{...notOpened,checklist:null},{...ready,requirements:{...ready.requirements,fingerprint:"stale"}},{...saved,checklist:{...saved.checklist,version:4}}]){
  assert.throws(()=>parseClassOpeningForPresentation(invalid,scope),/CHECKLIST_OPENING_UNVERIFIED/);
 }
 const replies=[ready,{...notOpened,checklist:null}];
 t.mock.method(globalThis,"fetch",()=>Promise.resolve(new Response(JSON.stringify({data:replies.shift()}))));
 assert.deepEqual(await readClassOpeningForPresentation(scope),prior);
 await assert.rejects(readClassOpeningForPresentation(scope),/CHECKLIST_OPENING_UNVERIFIED/);
});

void test("PAP-2439 compatibility read and legacy confirm response preserve verified immutable Checklist OPEN replay",async t=>{
 const reqs=[{itemId:id(81),itemVersion:1,label:"Desk",mode:"CHECK" as const},{itemId:id(82),itemVersion:2,label:"Tools",mode:"CHECK_PHOTO" as const}];
 const mixed=checklistOpened(reqs),zero=checklistOpened([reqs[0]!]),legacy={...opened,requirements:null,checklist:null};
 const replies=[checklistResponse(reqs),mixed,zero,legacy,{...mixed,checklist:{...mixed.checklist,version:99}},{...opened,requirements:null}];
 const calls:RequestInit[]=[];
 t.mock.method(globalThis,"fetch",(_url:string,init:RequestInit)=>{calls.push(init);return Promise.resolve(new Response(JSON.stringify({data:replies.shift()})));});
 assert.equal((await readClassOpening(scope)).checklistContract?.requirements?.requirements.length,2);
 const confirmed=await confirmClassOpening(scope,data);
 assert.deepEqual(confirmed,parseClassOpeningForPresentation(mixed,scope));
 assert.equal(confirmed.opening?.rounds?.[0]?.photos[0]?.fileName,"Tools");
 const checked=await confirmClassOpening(scope,data);
 assert.equal(checked.checklistContract?.checklist?.items[0]?.label,"Desk");
 assert.deepEqual(checked.opening?.rounds?.[0]?.photos,[]);
 assert.deepEqual(await confirmClassOpening(scope,data),parseClassOpeningForPresentation(legacy,scope));
 await assert.rejects(confirmClassOpening(scope,data),/CHECKLIST_OPENING_UNVERIFIED/);
 await assert.rejects(confirmClassOpening(scope,data),/CHECKLIST_OPENING_UNVERIFIED/);
 assert.equal(calls.length,6);
 for(const call of calls.slice(1))assert.deepEqual(JSON.parse(String(call.body)),{...scope,photo:{mimeType:"image/jpeg",base64:"/9j/4A=="}});
});

void test("PAP-2439 legacy append response accepts only genuine legacy and never silently discards item-bound or partial proof",async t=>{
 const prior=parseClassOpening(opened,scope).opening!;
 const correction={...first,eventId:id(7),roundId:id(7),privateAssetId:id(8),version:3};
 const corrected={...opened,history:[first,review,correction]};
 const legacy={...corrected,requirements:null,checklist:null};
 const item={itemId:id(81),itemVersion:1,label:"Tools",mode:"CHECK_PHOTO" as const};
 const initial=checklistOpened([item]);
 const reviewedEvent={...review,privateAssetIds:[],note:""};
 const later={...correction,privateAssetIds:[id(8)],note:""};
 const itemBound={...initial,history:[initial.history[0],reviewedEvent,later],checklist:{...initial.checklist,version:3,history:[...initial.checklist.history,
 {eventId:review.eventId,roundId:review.roundId,version:2,occurredAt:at,staffId:id(90),userId:null,kind:"REVIEW",verdict:"REJECTED",reason:review.reason},
 {eventId:later.eventId,roundId:later.roundId,version:3,occurredAt:at,staffId:id(80),userId:null,kind:"SUBMISSION",note:"",items:[{itemId:item.itemId,itemVersion:item.itemVersion,privateAssetId:id(8)}]}]}};
 assert.equal(parseClassOpeningForPresentation(itemBound,scope).checklistContract?.checklist?.version,3);
 const replies=[corrected,legacy,itemBound,{...corrected,requirements:null}],calls:RequestInit[]=[];
 t.mock.method(globalThis,"fetch",(_url:string,init:RequestInit)=>{calls.push(init);return Promise.resolve(new Response(JSON.stringify({data:replies.shift()})));});
 const key=newOpeningRequestKey();
 assert.deepEqual(await appendClassOpening(scope,prior,data,key),parseClassOpeningForPresentation(corrected,scope));
 assert.deepEqual(await appendClassOpening(scope,prior,data,key),parseClassOpeningForPresentation(legacy,scope));
 await assert.rejects(appendClassOpening(scope,prior,data,key),/không hợp lệ/);
 await assert.rejects(appendClassOpening(scope,prior,data,key),/CHECKLIST_OPENING_UNVERIFIED/);
 assert.equal(calls.length,4);
 assert.ok(calls.every(c=>c.body===calls[0]?.body));
});
