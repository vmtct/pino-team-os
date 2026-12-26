import {tosClassroomV18bApi} from "./tos-classroom-v18b-api";
import {tosMissionAssignmentApi,type TosMissionAssignmentRecord} from "./tos-mission-assignment-api";
import {readTosMissionCompletion} from "./tos-mission-completion-read";
import {assignmentScopeForCandidate} from "./tos-mission-assignment-workflow";

type Scope=Parameters<typeof tosMissionAssignmentApi.list>[0];
export type Stage=NonNullable<TosMissionAssignmentRecord["pathway"]>;
export function validStage(s:Stage|undefined,id:string,code:string):s is Stage{
 return !!s&&s.specialtyCode==="J02-C1"&&s.missionId===id&&s.code===code&&s.stageCount===2&&
 (s.stage===1||s.stage===2)&&typeof s.goal==="string"&&!!s.goal.trim()&&typeof s.title==="string"&&!!s.title.trim();
}
export type Step={stage:Stage;name:string;date:string;done:boolean|null;current:boolean};
export async function readJourney(scope:Scope,currentId:string,signal:AbortSignal):Promise<Step[]>{
 const rows=await tosMissionAssignmentApi.list({...scope,status:"ASSIGNED",limit:100,offset:0});
 signal.throwIfAborted();
 if(rows.length>=100||rows.some(x=>x.centerId!==scope.centerId||x.studentId!==scope.studentId))throw Error("scope");
 const pilot=rows.filter(x=>x.status==="ASSIGNED"&&/^AC-FIX-VER-CHR-M1-0[23]$/.test(x.missionCodeSnapshot));
 if(pilot.length>2||!pilot.some(x=>x.id===currentId&&x.contextKey===scope.teachingContextKey))throw Error("ambiguous");
 const result=await Promise.all(pilot.map(async row=>{
  const [runningClassId,date,extra]=row.contextKey.split(":");
  if(!runningClassId||!date||extra!==undefined)throw Error("date");
  const day=await tosClassroomV18bApi.today(scope.centerId,date);
  signal.throwIfAborted();
  if(day.centerId!==scope.centerId||day.localDate!==date)throw Error("scope");
  const occurrence=day.occurrences.find(x=>x.teachingContextKey===row.contextKey&&x.runningClassId===runningClassId);
  if(!occurrence)throw Error("roster");
  const verified=assignmentScopeForCandidate(day,occurrence,scope.studentId);
  const current=row.id===currentId;
  const source=current?row:(await tosMissionAssignmentApi.list({...verified,status:"ASSIGNED",limit:100,offset:0})).find(x=>x.id===row.id);
  signal.throwIfAborted();
  if(!source||source.version!==row.version||source.status!=="ASSIGNED"||source.contextKey!==row.contextKey||
    source.studentId!==scope.studentId||source.centerId!==scope.centerId||source.missionId!==row.missionId||
    !validStage(source.pathway,row.missionId,row.missionCodeSnapshot))throw Error("unverified");
  const proof=await readTosMissionCompletion(day,occurrence,scope.studentId,source,fetch,signal).catch(()=>null);
  signal.throwIfAborted();
  return {stage:source.pathway,name:source.missionNameSnapshot,date,done:proof?proof.executionStatus==="COMPLETED":null,current};
 }));
 if(new Set(result.map(r=>r.stage.stage)).size!==result.length)throw Error("duplicate");
 return result.sort((a,b)=>a.stage.stage-b.stage.stage);
}
