import {validPlan,type Roadmap} from "./pap2917-plan";
import {tosClassroomV18bApi} from "./tos-classroom-v18b-api";
import {tosMissionAssignmentApi} from "./tos-mission-assignment-api";
import {readTosMissionCompletion} from "./tos-mission-completion-read";
import {assignmentScopeForCandidate} from "./tos-mission-assignment-workflow";

type Scope=Parameters<typeof tosMissionAssignmentApi.list>[0];
export type PublishedPlan={id:string;version:number;plan:Roadmap};
export async function plans(scope:Scope,signal:AbortSignal):Promise<PublishedPlan[]>{
 const {centerId,studentId,localDate,runningClassId,teachingContextKey}=scope;
 const query=new URLSearchParams({centerId,studentId,localDate,runningClassId,teachingContextKey,pathways:"1"});
 const res=await fetch("/api/tos-learning/learning/mission-assignments?"+query,{cache:"no-store",signal});
 if(!res.ok)throw Error("unavailable");
 const {pathways}=await res.json() as {pathways:PublishedPlan[]};
 if(!Array.isArray(pathways)||!pathways.every(p=>p.id&&validPlan(p.plan)))throw Error("invalid");
 return pathways;
}
export type Step={code:string;date:string;done:boolean|null;current:boolean};
export async function readJourney(scope:Scope,codes:string[],signal:AbortSignal):Promise<Step[]>{
 const rows=await tosMissionAssignmentApi.list({...scope,status:"ASSIGNED",limit:100,offset:0});
 signal.throwIfAborted();
 if(rows.length>=100||rows.some(x=>x.centerId!==scope.centerId||x.studentId!==scope.studentId))throw Error("scope");
 const pilot=rows.filter(x=>x.status==="ASSIGNED"&&codes.includes(x.missionCodeSnapshot));
 const result:Step[]=[];
 for(const row of pilot){
  const [runningClassId,date,extra]=row.contextKey.split(":");
  if(!runningClassId||!date||extra!==undefined)continue;
  const day=await tosClassroomV18bApi.today(scope.centerId,date);
  signal.throwIfAborted();
  if(day.centerId!==scope.centerId||day.localDate!==date)throw Error("scope");
  const occurrence=day.occurrences.find(x=>x.teachingContextKey===row.contextKey&&x.runningClassId===runningClassId);
  if(!occurrence)continue;
  const verified=assignmentScopeForCandidate(day,occurrence,scope.studentId);
  const current=row.contextKey===scope.teachingContextKey;
  const source=current?row:(await tosMissionAssignmentApi.list({...verified,status:"ASSIGNED",limit:100,offset:0})).find(x=>x.id===row.id);
  signal.throwIfAborted();
  if(!source||source.version!==row.version||source.status!=="ASSIGNED"||source.contextKey!==row.contextKey||
    source.studentId!==scope.studentId||source.centerId!==scope.centerId||source.missionId!==row.missionId||
    source.missionCodeSnapshot!==row.missionCodeSnapshot)throw Error("unverified");
  const proof=await readTosMissionCompletion(day,occurrence,scope.studentId,source,fetch,signal).catch(()=>null);
  signal.throwIfAborted();
  result.push({code:source.missionCodeSnapshot,date,done:proof?proof.executionStatus==="COMPLETED":null,current});
 }
 return result;
}
