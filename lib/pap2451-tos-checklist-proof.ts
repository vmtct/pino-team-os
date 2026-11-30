/** PAP-2451: feature-owned TOS review proof, not a route parser or capability grant.
 * The future runtime adapter must provide existing authenticated, fresh read ports.
 * No synthetic state is sent to Core and no live roster is retained.
 */
import type {ChecklistStageConfig} from "./pap2451-checklist-stage-route";
import type {ClassOpeningScope,ClassOpeningSnapshot} from "./tos-class-opening-client";
type Scope=Readonly<ClassOpeningScope>;
type Actor=Readonly<{userId:string;staffMemberId:string|null;founderMode:boolean;credentialKind:string;centerIds:readonly string[];classroomAllowed:boolean}>;
type Day=Readonly<{centerId:string;today:string;classes:readonly {id:string;runningClassId:string}[]}>;
type Ports=Readonly<{actor:()=>Promise<Actor>;day:()=>Promise<Day>;opening:(scope:Scope)=>Promise<ClassOpeningSnapshot>;currentLocalDate:()=>string}>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const deny=():never=>{throw Error("Checklist TOS review admission denied");};
/** Only called after canonical runtime ingress validates host/path and selected Center.
 * Class opening must be legitimately available; an already-opened class remains live.
 */
export async function verifyTosChecklistReviewProof(config:ChecklistStageConfig,scope:Scope,ports:Ports){
 if(scope.centerId!==config.centerId||!uuid.test(scope.runningClassId)||!/^\d{4}-\d{2}-\d{2}$/.test(scope.localDate)||ports.currentLocalDate()!==scope.localDate)return deny();
 const verify=async()=>{
  const actor=await ports.actor();
  if(actor.userId!==config.tosActorId||actor.credentialKind!=="password"||actor.founderMode!==false||!actor.staffMemberId||actor.classroomAllowed!==true||!actor.centerIds.includes(scope.centerId))return deny();
  if(ports.currentLocalDate()!==scope.localDate)return deny();
  return actor.staffMemberId;
 };
 const staff=await verify();
 const day=await ports.day();
 if(day.centerId!==scope.centerId||day.today!==scope.localDate)return deny();
 const key=scope.runningClassId+":"+scope.localDate;
 const matches=day.classes.filter(row=>row.id===key);
 if(matches.length!==1||matches[0].runningClassId!==scope.runningClassId)return deny();
 const opening=await ports.opening(scope);
 if(opening.canConfirm!==true||opening.opening!==null)return deny();
 if(await verify()!==staff)return deny();
 // Recheck the opening after identity/scope refresh. Never infer confirmation from URL.
 const fresh=await ports.opening(scope);
 if(fresh.canConfirm!==true||fresh.opening!==null||ports.currentLocalDate()!==scope.localDate)return deny();
 return Object.freeze({surface:"TOS" as const,actorId:config.tosActorId,centerId:config.centerId,runningClassId:scope.runningClassId,localDate:scope.localDate});
}
