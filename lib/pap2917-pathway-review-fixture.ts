/** PAP-2917 M1B fixture adapter. ONLY synthetic data, no network, storage, or runtime authority. */
import {admitSelection,journey,notionSections,previousDiary,recommend,select,validate,validateCloseDiaryIntent,weeklyCadence,type Attempt,type DiaryIntent,type Mission,type Scope,type SelectionIntent,type Snapshot,type Slot,type NormalizedBlock} from "./pap2917-pathway-review-contract";
export const reviewCases=["Gia Huy","Mai Chi","Quang Minh","Thanh Hà"] as const;
export type ReviewCase=0|1|2|3;
export type ReviewCadence=3|4|5|6;
export type ReviewMedia={id:string;name:string;url:string;video?:boolean;ownerAttemptId?:string};
const definitions=[
 ["form","Hình khối & tỷ lệ","FIXED"],["light","Ánh sáng & bóng đổ","FIXED"],["character","Biểu cảm nhân vật","FIXED"],["composition","Bố cục minh họa","FIXED"],["anchor-character","Thiết kế nhân vật hoàn chỉnh","ANCHOR"],["anchor-illustration","Minh họa kể chuyện","ANCHOR"],["watercolor","Khám phá màu nước","ELECTIVE"],["collage","Collage tự do","ELECTIVE"],["pattern","Khám phá họa tiết","ELECTIVE"]
] as const;
const missions:Mission[]=definitions.map(([id,title,kind])=>({id,title,kind,active:true}));
const asset=(id:string):ReviewMedia=>({id:"seed-proof-"+id,name:missions.find(x=>x.id===id)?.title+".jpg",url:"/qa/pap2917-media/"+(id==="anchor-illustration"?"collage":id)+".jpg"});
const title=(id:string)=>missions.find(m=>m.id===id)!.title;
const scopeOf=(c:ReviewCase):Scope=>({centerId:"PAP2917-SYNTHETIC-CENTER",studentId:"PAP2917-SYNTHETIC-"+c,enrollmentId:"PAP2917-ENROLLMENT-"+c});
const today="2026-12-19";
const day=(offset:number)=>new Date(Date.UTC(2026,11,19+offset)).toISOString().slice(0,10);
export type ReviewState={snapshot:Snapshot;media:Readonly<Record<string,ReviewMedia>>;currentAttemptId:string|null;receipts:Readonly<Record<string,string>>;revision:number;reviewCase:ReviewCase};
export function makePathwayReview(c:ReviewCase,cadence:ReviewCadence=(3+c) as ReviewCadence,index=({0:0,1:3,2:1,3:3}[c])):ReviewState{
 const scope=scopeOf(c);const plan:Snapshot["plan"]={id:"review-plan-"+c,version:1,scope,cadence,majors:[{id:"character",title:"Character Design",fixedMissionIds:["form","light","character"],anchorMissionId:"anchor-character"},{id:"illustration",title:"Illustration",fixedMissionIds:c===2?["form","light","character"]:["form","light","composition"],anchorMissionId:"anchor-illustration"}],electivePool:["watercolor","collage","pattern"]};
 if(index<0||index>=cadence)throw Error("INVALID_REVIEW_SLOT");
 const fixed=weeklyCadence(plan);const todaySlot:Slot={id:"today",planVersion:1,date:today,index,majorId:fixed[index],state:"TODAY"};
 const future:Slot={id:"future-elective",planVersion:1,date:day(7),index:cadence-1,majorId:null,state:"FUTURE"};
 const history=["light",...(c>=1?["character"]:[]),...(c>=2&&c!==2?["composition"]:[]),...(c===3?["form","anchor-illustration"]:[])];
 const past:Slot[]=history.map((id,i)=>({id:"past-"+id,planVersion:1,date:day(-(history.length-i+1)),index:0,majorId:"character",state:"PAST"}));
 const results:Snapshot["results"]=history.map(id=>({scope,missionId:id,assignmentId:"assignment-"+id,executionVersion:1,state:"COMPLETED"}));
 const attempts:Attempt[]=history.map(id=>({id:"attempt-"+id,scope,missionId:id,kind:id.startsWith("anchor")?"ANCHOR":"FUNDAMENTAL",assignmentId:"assignment-"+id,slotId:"past-"+id,majorId:id==="composition"||id.startsWith("anchor-")?"illustration":"character",status:"COMPLETED",revision:1}));
 const media=Object.fromEntries(history.map(id=>[asset(id).id,asset(id)]));
 const diaries:Snapshot["diaries"]=history.map((id,i)=>({id:"diary-"+id,scope,slotId:"past-"+id,attemptId:"attempt-"+id,missionId:id,titleSnapshot:title(id),completed:true,closedAt:past[i].date+"T11:00:00Z",note:"Đã nghiệm thu bài luyện tập mẫu.",interest:4,evidenceIds:[asset(id).id]}));
 if(c!==3){const p:Slot={id:"past-form",planVersion:1,date:day(-1),index:0,majorId:"character",state:"PAST"};past.push(p);results.push({scope,missionId:"form",assignmentId:"assignment-form",executionVersion:1,state:"IN_PROGRESS"});attempts.push({scope,id:"attempt-form",missionId:"form",kind:"FUNDAMENTAL",assignmentId:"assignment-form",slotId:p.id,majorId:"character",status:"IN_PROGRESS",revision:1});media[asset("form").id]=asset("form");diaries.push({scope,id:"diary-form",slotId:p.id,attemptId:"attempt-form",missionId:"form",titleSnapshot:title("form"),completed:false,closedAt:p.date+"T11:00:00Z",note:"Đã xác định khối chính. Cần chỉnh tỷ lệ và trọng tâm.",interest:3,evidenceIds:[asset("form").id]});}
 const snapshot:Snapshot={plan,missions:missions.map(m=>({...m})),slots:[...past,todaySlot,future],results,attempts,diaries}; validate(snapshot);
 return {snapshot,media,currentAttemptId:null,receipts:{},revision:1,reviewCase:c};
}
export function pathwayReviewView(state:ReviewState){
 const s=state.snapshot;const slot=s.slots.find(x=>x.state==="TODAY")!;
 const active=s.attempts.find(a=>a.id===state.currentAttemptId&&a.status==="IN_PROGRESS")??null;
 const alternatives=s.missions.flatMap(m=>{try{return [select(s,slot.id,m.id)]}catch{return []}});
 return {scope:s.plan.scope,revision:state.revision,cadence:s.plan.cadence,majors:s.plan.majors,slot,active,previous:previousDiary(s,slot.id),recommended:recommend(s,slot.id),alternatives,journeys:s.plan.majors.map(m=>({major:m,rows:journey(s,m.id)})),diaries:s.diaries.slice().sort((a,b)=>b.closedAt.localeCompare(a.closedAt)),media:state.media};
}
export function selectReviewMission(state:ReviewState,intent:SelectionIntent):ReviewState{
 if(state.receipts[intent.idempotencyKey])return state;
 const s=state.snapshot;const selected=admitSelection(s,intent).choice;
 const attempt:Attempt=selected.resumeAttemptId?s.attempts.find(a=>a.id===selected.resumeAttemptId)!:{id:"review-attempt-"+(state.revision+1),scope:s.plan.scope,missionId:selected.missionId,kind:selected.kind,advance:selected.advance,assignmentId:s.results.find(r=>r.missionId===selected.missionId)?.assignmentId??"assignment-"+selected.missionId,slotId:intent.slotId,majorId:selected.majorId,status:"IN_PROGRESS",revision:1};
 const next:Snapshot={...s,attempts:selected.resumeAttemptId?s.attempts:[...s.attempts,attempt],results:!["FUNDAMENTAL","ANCHOR"].includes(attempt.kind)||s.results.some(r=>r.missionId===attempt.missionId)?s.results:[...s.results,{scope:s.plan.scope,missionId:attempt.missionId,assignmentId:attempt.assignmentId,executionVersion:0,state:"IN_PROGRESS"}]};
 validate(next);return {...state,snapshot:next,currentAttemptId:attempt.id,receipts:{...state.receipts,[intent.idempotencyKey]:attempt.id},revision:state.revision+1};
}
export function saveReviewDiary(state:ReviewState,intent:DiaryIntent):ReviewState{
 if(state.receipts[intent.idempotencyKey])return state;
 const s=state.snapshot;const active=s.attempts.find(a=>a.id===state.currentAttemptId&&a.status==="IN_PROGRESS")??null;
 const slot=s.slots.find(x=>x.state==="TODAY")!;
 validateCloseDiaryIntent(intent,{diaryId:"review-diary-"+state.revision,version:state.revision,scope:s.plan.scope,attempt:active,confirmedEvidenceIds:active?Object.keys(state.media).filter(id=>id==="seed-proof-"+active.missionId||state.media[id]?.ownerAttemptId===active.id):[]},s.plan.scope);
 const done=intent.completed===true;const diary:Snapshot["diaries"][number]={id:intent.diaryId,scope:s.plan.scope,slotId:slot.id,attemptId:active?.id,missionId:active?.missionId,titleSnapshot:active?title(active.missionId):"Trải nghiệm buổi học",completed:intent.completed,closedAt:today+"T11:00:"+String(state.revision).padStart(2,"0")+"Z",note:intent.notes.trim(),interest:intent.interest,evidenceIds:[...intent.evidenceIds]};
 const next:Snapshot={...s,diaries:[...s.diaries,diary],attempts:s.attempts.map(a=>a.id===active?.id?{...a,revision:a.revision+1,status:done?"COMPLETED":"IN_PROGRESS"}:a),results:done&&active&&["FUNDAMENTAL","ANCHOR"].includes(active.kind)?s.results.map(r=>r.missionId===active.missionId?{...r,state:"COMPLETED",executionVersion:r.executionVersion+1}:r):s.results};
 validate(next);return {...state,snapshot:next,currentAttemptId:done?null:state.currentAttemptId,revision:state.revision+1,receipts:{...state.receipts,[intent.idempotencyKey]:diary.id}};
}
export function pathwayReviewNotion(blocks:NormalizedBlock[]){return notionSections(blocks)}

/** Browser-only preview, never an R2 receipt. Only the current synthetic attempt owns it. */
export function addReviewMedia(state:ReviewState,input:{name:string;url:string;mime:string}):{state:ReviewState;id:string}{
 const active=state.snapshot.attempts.find(a=>a.id===state.currentAttemptId&&a.status==="IN_PROGRESS");
 if(!active||!input.name.trim()||!input.url.startsWith("blob:")||! /^(image\/(jpeg|png|webp)|video\/(mp4|webm|quicktime))$/.test(input.mime))throw Error("INVALID_REVIEW_MEDIA");
 const id="review-media-"+active.id+"-"+(Object.keys(state.media).length+1);
 return {id,state:{...state,media:{...state.media,[id]:{id,name:input.name,url:input.url,video:input.mime.startsWith("video/"),ownerAttemptId:active.id}}}};
}

/** QA controller only; changes cadence/slot without resetting results, past diaries or attempts. */
export type PathwayQaConfig={n:ReviewCadence;slot:number};
export function reconfigurePathwayQa(state:ReviewState,config:PathwayQaConfig):ReviewState{
 const s=state.snapshot,today=s.slots.find(x=>x.state==="TODAY")!;
 if(![3,4,5,6].includes(config.n)||!Number.isInteger(config.slot)||config.slot<0||config.slot>=config.n)throw Error("INVALID_REVIEW_SLOT");
 if(s.plan.cadence===config.n&&today.index===config.slot)return state;
 const plan={...s.plan,cadence:config.n,version:s.plan.version+1};
 const schedule=weeklyCadence(plan);
 const slots:Slot[]=s.slots.map(slot=>slot.state==="PAST"?slot:slot.state==="TODAY"?{...slot,index:config.slot,majorId:schedule[config.slot],planVersion:plan.version}:{...slot,index:config.n-1,majorId:null,planVersion:plan.version});
 const snapshot={...s,plan,slots};validate(snapshot);return {...state,snapshot,revision:state.revision+1};
}
