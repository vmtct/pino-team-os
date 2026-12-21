/** PAP-2916 / PAP-2917. Source-only R4 contract candidate. No DB, auth or reward writer. */
export type Id=string;
export type Scope={centerId:Id;studentId:Id;enrollmentId:Id};
export type Mission={id:Id;title:string;kind:"FIXED"|"ANCHOR"|"ELECTIVE";active:boolean};
export type Major={id:Id;title:string;fixedMissionIds:Id[];anchorMissionId:Id};
export type Plan={id:Id;version:number;scope:Scope;majors:Major[];cadence:3|4|5|6;electivePool:Id[]};
export type Slot={id:Id;planVersion:number;date:string;index:number;majorId:Id|null;state:"PAST"|"TODAY"|"FUTURE"};
export type FundamentalResult={scope:Scope;missionId:Id;assignmentId:Id;executionVersion:number;state:"IN_PROGRESS"|"COMPLETED"};
export type Attempt={id:Id;scope:Scope;missionId:Id;kind:"FUNDAMENTAL"|"ANCHOR"|"ADVANCED"|"ELECTIVE";advance?:number;assignmentId:Id;slotId:Id;majorId:Id|null;status:"IN_PROGRESS"|"COMPLETED";revision:number};
export type Diary={id:Id;scope:Scope;slotId:Id;attemptId?:Id;missionId?:Id;titleSnapshot?:string;completed:boolean|null;closedAt:string;note:string;interest:number|null;evidenceIds:Id[]};
export type Snapshot={plan:Plan;missions:Mission[];slots:Slot[];results:FundamentalResult[];attempts:Attempt[];diaries:Diary[]};
export type Choice={missionId:Id;kind:Attempt["kind"];majorId:Id|null;advance?:number;resumeAttemptId?:Id};
export type Selection={choice:Choice;requiresPathwayWarning:boolean;requiresElectiveIntro:boolean};
const sameScope=(a:Scope,b:Scope)=>a.centerId===b.centerId&&a.studentId===b.studentId&&a.enrollmentId===b.enrollmentId;
const fail=(code:string):never=>{throw new Error(code)};
const unique=(xs:Id[])=>new Set(xs).size===xs.length;
const requireId=(x:unknown)=>typeof x==="string"&&x.trim().length>0;
const completed=(s:Snapshot,id:Id)=>s.results.some(r=>r.missionId===id&&r.state==="COMPLETED");
const anchorReady=(s:Snapshot,m:Major)=>m.fixedMissionIds.every(id=>completed(s,id));
const lookup=(s:Snapshot,id:Id)=>s.missions.find(m=>m.id===id);
export function weeklyCadence(plan:Plan):Array<Id|null>{
 const ids=plan.majors.map(m=>m.id);
 if(ids.length<1||ids.length>2||!unique(ids)||![3,4,5,6].includes(plan.cadence))fail("PLAN_INVALID");
 return [...Array.from({length:plan.cadence-1},(_,i)=>ids[i%ids.length]),null];
}
export function validate(s:Snapshot):void{
 const {plan,missions,results,attempts,diaries,slots}=s; weeklyCadence(plan);
 if(!Object.values(plan.scope).every(requireId)||!requireId(plan.id)||!Number.isInteger(plan.version)||plan.version<1)fail("PLAN_IDENTITY");
 if(!unique(missions.map(m=>m.id))||!unique(plan.electivePool)||!unique(plan.majors.map(m=>m.anchorMissionId)))fail("DUPLICATE_ID");
 const map=new Map(missions.map(m=>[m.id,m]));
 for(const m of plan.majors){
  if(!m.fixedMissionIds.length||!unique(m.fixedMissionIds)||!m.fixedMissionIds.every(id=>map.get(id)?.active&&map.get(id)?.kind==="FIXED")||map.get(m.anchorMissionId)?.kind!=="ANCHOR"||!map.get(m.anchorMissionId)?.active)fail("MAJOR_MISSION_INVALID");
 }
 if(plan.electivePool.length<2||!plan.electivePool.every(id=>map.get(id)?.kind==="ELECTIVE"&&map.get(id)?.active))fail("ELECTIVE_POOL_INVALID");
 if(!unique(slots.map(x=>x.id))||slots.some(x=>x.planVersion>plan.version||x.planVersion<1||!Number.isInteger(x.index)||x.index<0||x.index>5||(x.state!=="PAST"&&(x.planVersion!==plan.version||x.index>=plan.cadence||weeklyCadence(plan)[x.index]!==x.majorId))))fail("SLOT_INVALID");
 if([...results,...attempts,...diaries].some(x=>!sameScope(x.scope,plan.scope)))fail("SCOPE_MISMATCH");
 if(!unique(results.map(x=>x.missionId))||results.some(x=>!map.has(x.missionId)||map.get(x.missionId)?.kind==="ELECTIVE"||!requireId(x.assignmentId)||!Number.isInteger(x.executionVersion)||x.executionVersion<0))fail("CANONICAL_RESULT_INVALID");
 if(!unique(attempts.map(x=>x.id))||!unique(diaries.map(x=>x.id)))fail("DUPLICATE_ATTEMPT_OR_DIARY");
 const open=attempts.filter(a=>a.status==="IN_PROGRESS");
 if(!unique(open.map(a=>a.missionId)))fail("OPEN_ATTEMPT_CONFLICT");
 const groups=new Map<Id,Attempt[]>();
 for(const a of attempts){
  const m=map.get(a.missionId),slot=slots.find(x=>x.id===a.slotId);
  if(!m||!slot||!requireId(a.assignmentId)||!Number.isInteger(a.revision)||a.revision<1)fail("ATTEMPT_INVALID");
  if(a.kind==="ADVANCED"){if(m?.kind!=="FIXED"||!Number.isInteger(a.advance)||a.advance!<1)fail("ADVANCED_INVALID");const arr=groups.get(a.missionId)||[];arr.push(a);groups.set(a.missionId,arr)}
  else if(a.advance!==undefined||((a.kind==="FUNDAMENTAL"?"FIXED":a.kind)!==m?.kind))fail("ATTEMPT_KIND_INVALID");
  if(a.kind==="ELECTIVE"&&a.majorId!==null)fail("ELECTIVE_MAJOR_INVALID");
  if(a.kind!=="ELECTIVE"&&!a.majorId)fail("MAJOR_REQUIRED");
 }
 for(const xs of groups.values()){xs.sort((a,b)=>a.advance!-b.advance!);if(xs.some((a,i)=>a.advance!==i+1||i<xs.length-1&&a.status!=="COMPLETED"))fail("ADVANCED_SEQUENCE_INVALID")}
 if(!unique(attempts.filter(a=>a.kind==="ELECTIVE").map(a=>a.slotId)))fail("ELECTIVE_SLOT_CONFLICT");
 for(const d of diaries){
  const a=attempts.find(x=>x.id===d.attemptId);
  if((d.attemptId!==undefined&&(!a||a.missionId!==d.missionId))||(!d.attemptId&&d.missionId!==undefined)||!slots.some(x=>x.id===d.slotId)||!unique(d.evidenceIds))fail("DIARY_PROVENANCE_INVALID");
 }
 for(const a of attempts.filter(a=>(a.kind==="ADVANCED"||a.kind==="ELECTIVE")&&a.status==="COMPLETED"))if(!diaries.some(d=>d.attemptId===a.id&&d.completed===true))fail("ATTEMPT_COMPLETION_WITHOUT_DIARY");
}
const belongs=(s:Snapshot,c:Choice,major:Id|null)=>major===null?c.kind==="ELECTIVE":c.kind!=="ELECTIVE"&&!!s.plan.majors.find(m=>m.id===major&&(m.fixedMissionIds.includes(c.missionId)||m.anchorMissionId===c.missionId));
function choice(s:Snapshot,id:Id,majorId:Id|null,slotId:Id):Choice{
 const m=lookup(s,id);if(!m||!m.active)return fail("MISSION_UNAVAILABLE");
 const resumed=s.attempts.find(a=>a.missionId===id&&a.status==="IN_PROGRESS");
 if(resumed){if(resumed.kind==="ANCHOR"&&!s.plan.majors.some(x=>x.anchorMissionId===id&&anchorReady(s,x)))return fail("ANCHOR_LOCKED");if(resumed.kind==="ADVANCED"&&!completed(s,id))return fail("FUNDAMENTAL_REOPENED");return {missionId:id,kind:resumed.kind,majorId:resumed.majorId,advance:resumed.advance,resumeAttemptId:resumed.id};}
 if(m.kind==="ELECTIVE"){if(!s.plan.electivePool.includes(id))return fail("ELECTIVE_NOT_IN_POOL");if(s.attempts.some(a=>a.kind==="ELECTIVE"&&a.slotId===slotId))return fail("ELECTIVE_SLOT_ALREADY_SELECTED");return {missionId:id,kind:"ELECTIVE",majorId:null}}
 const major=s.plan.majors.find(x=>x.id===majorId&&(x.fixedMissionIds.includes(id)||x.anchorMissionId===id))||s.plan.majors.find(x=>x.fixedMissionIds.includes(id)||x.anchorMissionId===id);
 if(!major)return fail("MISSION_OUTSIDE_ENROLLED_MAJORS");
 if(m.kind==="ANCHOR"){if(!anchorReady(s,major))return fail("ANCHOR_LOCKED");if(completed(s,id))return fail("ANCHOR_ALREADY_COMPLETED");return {missionId:id,kind:"ANCHOR",majorId:major.id}}
 if(!completed(s,id))return {missionId:id,kind:"FUNDAMENTAL",majorId:major.id};
 const last=Math.max(0,...s.attempts.filter(a=>a.missionId===id&&a.kind==="ADVANCED"&&a.status==="COMPLETED").map(a=>a.advance!));
 return {missionId:id,kind:"ADVANCED",majorId:major.id,advance:last+1};
}
export function select(s:Snapshot,slotId:Id,missionId:Id):Selection{
 validate(s);const slot=s.slots.find(x=>x.id===slotId&&x.state==="TODAY");if(!slot)return fail("SLOT_NOT_TODAY");const c=choice(s,missionId,slot.majorId,slotId);
 return {choice:c,requiresPathwayWarning:!belongs(s,c,slot.majorId),requiresElectiveIntro:c.kind==="ELECTIVE"&&!c.resumeAttemptId};
}
export function recommend(s:Snapshot,slotId:Id):Selection[]{
 validate(s);const slot=s.slots.find(x=>x.id===slotId&&x.state==="TODAY");if(!slot)return fail("SLOT_NOT_TODAY");
 const active=s.attempts.find(a=>a.status==="IN_PROGRESS"&&belongs(s,a,slot.majorId)&&!(a.kind==="ADVANCED"&&!completed(s,a.missionId))&&!(a.kind==="ANCHOR"&&!s.plan.majors.some(m=>m.anchorMissionId===a.missionId&&anchorReady(s,m))));
 if(active)return [select(s,slotId,active.missionId)];
 if(slot.majorId===null){const prior=s.attempts.find(a=>a.kind==="ELECTIVE"&&a.slotId===slot.id);if(prior)return [];return s.plan.electivePool.slice(0,2).map(id=>select(s,slotId,id))}
 const major=s.plan.majors.find(m=>m.id===slot.majorId)!;
 const missing=major.fixedMissionIds.filter(id=>!completed(s,id)); const pending=missing.find(id=>!s.attempts.some(a=>a.missionId===id&&a.kind==="ADVANCED"&&a.status==="IN_PROGRESS")); if(pending)return [select(s,slotId,pending)]; if(missing.length)return [];
 if(!completed(s,major.anchorMissionId))return [select(s,slotId,major.anchorMissionId)];
 return [select(s,slotId,major.fixedMissionIds[0])];
}
export type JourneyRow={key:string;missionId?:Id;title:string;kind:"FIXED"|"ANCHOR"|"ELECTIVE";status:"NOT_STARTED"|"IN_PROGRESS"|"COMPLETED"|"LOCKED"|"FUTURE"|"PAST_UNSELECTED";sharedMajorIds:Id[];evidenceIds:Id[];advanced:Array<{n:number;status:Attempt["status"];evidenceIds:Id[]}>};
const evidence=(s:Snapshot,attemptIds:Id[])=>[...new Set(s.diaries.filter(d=>d.attemptId&&attemptIds.includes(d.attemptId)&&d.completed===true).flatMap(d=>d.evidenceIds))];
export function journey(s:Snapshot,majorId:Id):JourneyRow[]{
 validate(s);const m=s.plan.majors.find(x=>x.id===majorId);if(!m)return fail("MAJOR_NOT_ENROLLED");
 const row=(id:Id,kind:"FIXED"|"ANCHOR"):JourneyRow=>{const as=s.attempts.filter(a=>a.missionId===id);const done=completed(s,id);const status:JourneyRow["status"]=done?"COMPLETED":as.some(a=>a.status==="IN_PROGRESS")||s.results.some(r=>r.missionId===id&&r.state==="IN_PROGRESS")?"IN_PROGRESS":kind==="ANCHOR"&&!anchorReady(s,m)?"LOCKED":"NOT_STARTED";
 return {key:id,missionId:id,title:lookup(s,id)!.title,kind,status,sharedMajorIds:kind==="FIXED"?s.plan.majors.filter(x=>x.fixedMissionIds.includes(id)).map(x=>x.id):[m.id],evidenceIds:done?evidence(s,as.filter(a=>a.kind!=="ADVANCED"&&a.assignmentId===s.results.find(r=>r.missionId===id)?.assignmentId).map(a=>a.id)):[],advanced:as.filter(a=>a.kind==="ADVANCED").map(a=>({n:a.advance!,status:a.status,evidenceIds:evidence(s,[a.id])})).sort((a,b)=>a.n-b.n)}};
 const electives:JourneyRow[]=s.slots.filter(slot=>slot.majorId===null||s.attempts.some(a=>a.kind==="ELECTIVE"&&a.slotId===slot.id)).map(slot=>{const a=s.attempts.find(x=>x.kind==="ELECTIVE"&&x.slotId===slot.id);return {key:slot.id,missionId:a?.missionId,title:a?"Tự chọn · "+(s.diaries.find(d=>d.attemptId===a.id)?.titleSnapshot||lookup(s,a.missionId)!.title):"Tự chọn",kind:"ELECTIVE",status:a?a.status:slot.state==="PAST"?"PAST_UNSELECTED":"FUTURE",sharedMajorIds:[],evidenceIds:a?.status==="COMPLETED"?evidence(s,[a.id]):[],advanced:[]}});
 return [...m.fixedMissionIds.map(id=>row(id,"FIXED")),...electives,row(m.anchorMissionId,"ANCHOR")];
}
export function previousDiary(s:Snapshot,todaySlotId:Id):Diary|undefined{validate(s);return s.diaries.filter(d=>d.slotId!==todaySlotId&&s.slots.some(x=>x.id===d.slotId&&x.state==="PAST")).sort((a,b)=>b.closedAt.localeCompare(a.closedAt)||b.id.localeCompare(a.id))[0]}
export type NormalizedBlock={id:Id;type:string;level?:number;text?:{text:string}[];checked?:boolean;children?:NormalizedBlock[]};
const text=(b:NormalizedBlock)=>b.text?.map(r=>r.text).join("").trim()||"";
export function notionSections(blocks:NormalizedBlock[]):{checklist:{blockId:Id;label:string}[];extensions:{blockId:Id;brief:string}[]}{
 function section(name:string){const matches=blocks.map((b,i)=>b.type==="heading"&&b.level===2&&text(b)===name?i:-1).filter(i=>i>=0);if(matches.length>1)return fail("DUPLICATE_NOTION_SECTION");if(!matches.length)return [];const tail=blocks.slice(matches[0]+1);const stop=tail.findIndex(b=>b.type==="heading");return stop<0?tail:tail.slice(0,stop)}
 const checks=section("Checklist nhiệm vụ").filter(b=>b.type==="todo"&&text(b)).map(b=>({blockId:b.id,label:text(b)}));
 const extensions=section("Mở rộng").filter(b=>b.type==="bullet"&&text(b)).map(b=>({blockId:b.id,brief:text(b)}));
 if(!unique(checks.map(x=>x.blockId))||!unique(extensions.map(x=>x.blockId))||extensions.length===1||extensions.length>3)return fail("NOTION_SECTION_INVALID");
 return {checklist:checks,extensions}; // Notion checked is deliberately discarded; UI state only.
}
// A preview is not a write. Core re-evaluates current snapshot and version before admission.
export type SelectionIntent={slotId:Id;missionId:Id;planVersion:number;expectedAttemptRevision:number|null;pathwayWarningAccepted:boolean;electiveIntroAccepted:boolean;idempotencyKey:Id};
export function admitSelection(s:Snapshot,i:SelectionIntent):Selection{
 if(i.planVersion!==s.plan.version)return fail("PLAN_VERSION_CONFLICT");
 if(typeof i.idempotencyKey!=="string"||i.idempotencyKey.length<8||i.idempotencyKey.length>120)return fail("IDEMPOTENCY_KEY_INVALID");
 const selection=select(s,i.slotId,i.missionId);
 const resumed=s.attempts.find(a=>a.id===selection.choice.resumeAttemptId);
 if((resumed?.revision??null)!==i.expectedAttemptRevision)return fail("ATTEMPT_VERSION_CONFLICT");
 if(selection.requiresPathwayWarning&&!i.pathwayWarningAccepted)return fail("PATHWAY_WARNING_CONFIRMATION_REQUIRED");
 if(selection.requiresElectiveIntro&&!i.electiveIntroAccepted)return fail("ELECTIVE_INTRO_CONFIRMATION_REQUIRED");
 return selection;
}
export type DiaryIntent={diaryId:Id;attemptId:Id|null;expectedDiaryVersion:number;expectedAttemptRevision:number|null;completed:boolean|null;interest:number|null;notes:string;difficulty?:string|null;evidenceIds:Id[];idempotencyKey:Id};
// Inputs are server-authorized receipts and native open diary, not client proof/identity claims.
export function validateDiaryIntent(intent:DiaryIntent,source:{diaryId:Id;version:number;scope:Scope;attempt:Attempt|null;confirmedEvidenceIds:Id[]},scope:Scope):void{
 if(!sameScope(source.scope,scope)||source.diaryId!==intent.diaryId||source.attempt&&!sameScope(source.attempt.scope,scope))fail("DIARY_SCOPE_MISMATCH");
 if(intent.expectedDiaryVersion!==source.version||intent.attemptId!==(source.attempt?.id??null)||intent.expectedAttemptRevision!==(source.attempt?.revision??null))fail("DIARY_VERSION_CONFLICT");
 if(typeof intent.idempotencyKey!=="string"||intent.idempotencyKey.length<8||intent.idempotencyKey.length>120)fail("IDEMPOTENCY_KEY_INVALID");
 if(intent.completed!==null&&typeof intent.completed!=="boolean"||intent.completed===true&&!source.attempt)fail("DIARY_RESULT_INVALID");
 if(intent.interest!==null&&(!Number.isInteger(intent.interest)||intent.interest<1||intent.interest>4))fail("DIARY_INTEREST_INVALID");
 if(typeof intent.notes!=="string"||!unique(intent.evidenceIds)||intent.evidenceIds.some(id=>!source.confirmedEvidenceIds.includes(id)))fail("DIARY_EVIDENCE_NOT_CONFIRMED");
 // Native close constraints still authoritative: notes, required interest/evidence and allowed role/context.
}
export function validateCloseDiaryIntent(intent:DiaryIntent,source:Parameters<typeof validateDiaryIntent>[1],scope:Scope):void{
 validateDiaryIntent(intent,source,scope);
 if(intent.interest===null)fail("INTEREST_INVALID");
 if(!intent.notes.trim())fail("DIARY_NOTES_REQUIRED");
 if(intent.interest===1&&!intent.difficulty?.trim())fail("DIFFICULTY_REQUIRED");
 // The existing Core close and TOS surface-specific evidence requirements remain authoritative.
}
