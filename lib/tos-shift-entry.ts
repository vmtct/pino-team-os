import type {WorkforceContext} from "./workforce-api";
type Scope={userId:string;staffMemberId:string;centerId:string};
// Start a fresh self read on click, never cache the schedule or a write admission.
export function createShiftEntry(clock=()=>performance.now()){
 let pending:{actor:Scope;until:number;result:Promise<WorkforceContext|undefined>}|undefined;
 return {
  start(actor:Scope,read:()=>Promise<WorkforceContext>){
   const item={actor,until:clock()+1500,result:read().catch(()=>undefined)};
   pending=item;
   setTimeout(()=>{if(pending===item)pending=undefined},1500);
  },
  take(actor?:Scope){
   const item=pending;
   pending=undefined;
   if(!item||!actor||clock()>=item.until||item.actor.userId!==actor.userId||
    item.actor.staffMemberId!==actor.staffMemberId||item.actor.centerId!==actor.centerId)return;
   return item.result.then(ctx=>{
    if(!ctx||clock()>=item.until||ctx.founderMode||ctx.userId!==actor.userId||
      ctx.staffMemberId!==actor.staffMemberId||!ctx.centers.some(c=>c.id===actor.centerId))return;
    return ctx;
   });
  }
 };
}
export const shiftEntry=createShiftEntry();
