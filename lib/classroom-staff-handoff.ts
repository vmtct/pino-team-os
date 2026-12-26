import type {WorkforceContext} from "./workforce-api";
type Actor=Pick<WorkforceContext,"userId"|"staffMemberId">&{centerId:string};
export function createStaffHandoff(){
 let pending:{ctx:WorkforceContext;centerId:string;until:number}|undefined;
 return {
  offer(ctx:WorkforceContext,centerId:string){
   pending=undefined;
   if(ctx.founderMode||!ctx.staffMemberId||!ctx.centers.some(c=>c.id===centerId))return;
   const value={ctx,centerId,until:performance.now()+2500};
   pending=value;
   setTimeout(()=>{if(pending===value)pending=undefined},2500);
  },
  take(actor?:Actor){
   const entry=pending;
   pending=undefined;
   if(!actor||!entry||entry.until<=performance.now()||entry.centerId!==actor.centerId||
      entry.ctx.userId!==actor.userId||entry.ctx.staffMemberId!==actor.staffMemberId)return;
   return entry.ctx;
  }
 };
}
export const classroomStaff=createStaffHandoff();
