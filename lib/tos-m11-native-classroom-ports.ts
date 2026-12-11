import {createM11TosShiftFetch,m11TosShiftScopeMatches,type M11TosShiftScope} from "./tos-m11-native-shift";
import {validM11ClassroomDay} from "./tos-m11-native-classroom";
import {createWorkforceApi} from "./workforce-api";
import {createV18bApiTransport,V18bCoreError} from "./tos-classroom-v18b-api";
import {createTosLearningApi} from "./tos-learning-api";
import {loadClassroomV4} from "./tos-classroom-v4-reader";
import {readClassOpeningForPresentation,classOpeningPhoto,type ClassOpeningScope} from "./tos-class-opening-client";
import {createTosMissionAssignmentApiTransport} from "./tos-mission-assignment-api";
import type {startMissionAssignmentTabRead} from "./tos-mission-assignment-tab-read";
export function createM11ClassroomReadPorts(scope:M11TosShiftScope,fetcher?:typeof fetch){
 const transport=createM11TosShiftFetch(scope,fetcher,false,false,true),workforce=createWorkforceApi(transport);
 const reprove=async()=>{const ctx=await workforce.context();if(!m11TosShiftScopeMatches(ctx.data,scope))throw new V18bCoreError(401,"STAFF_SCOPE_CHANGED","Phiên làm việc đã thay đổi.");};
 const center=(id:string)=>{if(id!==scope.centerId)throw new V18bCoreError(403,"CENTER_SCOPE_DENIED","Center scope denied");};
 const raw=createV18bApiTransport(false,transport),learning=createTosLearningApi(transport);
 const today:typeof raw.today=async(c,d)=>{center(c);const value=await raw.today(c,d);if(!validM11ClassroomDay(value,c,d))throw new V18bCoreError(502,"CLASSROOM_SCOPE_MISMATCH","Classroom scope mismatch");await reprove();return value;};
 const classroom={today,diariesForOccurrence:raw.diariesForOccurrence,missionLinks:raw.missionLinks};
 const assignments=createTosMissionAssignmentApiTransport(false,transport),list=assignments.list;
 assignments.list=async input=>{center(input.centerId);const rows=await list(input);await reprove();return rows;};
 const missionRead:NonNullable<Parameters<typeof startMissionAssignmentTabRead>[2]>={today,assignments};
 return {missionRead,
  load:async(c:string,d:string,label:string)=>{center(c);const value=await loadClassroomV4(c,d,label,{classroom,learning});await reprove();return value;},
  opening:async(s:ClassOpeningScope,signal?:AbortSignal)=>{center(s.centerId);const v=await readClassOpeningForPresentation(s,signal,transport);signal?.throwIfAborted();await reprove();signal?.throwIfAborted();return v;},
  photo:async(s:ClassOpeningScope,receipt:string,asset:string,signal?:AbortSignal)=>{center(s.centerId);const v=await classOpeningPhoto(s,receipt,asset,signal,transport);signal?.throwIfAborted();await reprove();signal?.throwIfAborted();return v;}
 };
}
export type M11ClassroomReadPorts=ReturnType<typeof createM11ClassroomReadPorts>;
