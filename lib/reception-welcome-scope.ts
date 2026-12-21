import type { Assignment } from "./workforce-api";
import { ownReceptionAssignments } from "./tos-vnext-reception";

// Presentation guard only. Core must recheck the authenticated actor, Center,
// assigned role and effective shift window on every lookup and command.
export type WelcomeScope = Readonly<{
  actorId:string;
  centerId:string;
  workDate:string;
  assignmentId:string;
  startsAt:number;
  expiresAt:number;
}>;

export function welcomeScopeKey(scope:WelcomeScope, actorId:string | undefined,
  centerId:string, workDate:string, assignments:readonly Assignment[], now:number):string | null {
  if (!actorId || !scope.assignmentId || actorId!==scope.actorId ||
      scope.centerId!==centerId || scope.workDate!==workDate ||
      !Number.isSafeInteger(scope.startsAt) || !Number.isSafeInteger(scope.expiresAt) ||
      !Number.isFinite(now) || now<scope.startsAt || now>=scope.expiresAt) return null;
  const matches=ownReceptionAssignments(assignments,centerId,workDate)
    .filter(a=>a.id===scope.assignmentId);
  const work=matches[0]?.effectiveWork;
  if(matches.length!==1 || work?.reconciliationRequired ||
     (work && work.assignmentId!==scope.assignmentId)) return null;
  return JSON.stringify([actorId,centerId,workDate,scope.assignmentId,scope.startsAt,scope.expiresAt]);
}
