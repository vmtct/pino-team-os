/** PAP-2489: server-only admission input, never a browser identity source.
 * The exact actor is derived independently from the current HO shell. */
import {authorizeHoShell} from "./ho-auth";
import {handleChecklistConfiguration,type ChecklistFacadeEnv} from "./checklist-configuration-facade";
import {checklistCapabilityRequest,decodeChecklistCapability,type ExpectedChecklistContext} from "./checklist-configuration-capability";
import {checklistExpectedPrincipalHeader} from "./checklist-configuration-browser";
import {configuredChecklistRuntime} from "./checklist-runtime-ingress";
import type {HoChecklistProof} from "./checklist-configuration-session";
export type HoChecklistAdmission=Readonly<{context:Extract<ExpectedChecklistContext,{surface:"HO"}>;proof:HoChecklistProof}>;
export async function readHoChecklistAdmission(incoming:Headers,env:ChecklistFacadeEnv):Promise<HoChecklistAdmission|null>{
 if(!configuredChecklistRuntime(env)||!env.PINO_HO_CHECKLIST_CORE)return null;
 try{
  const actor=await authorizeHoShell(incoming,env);
  const context=Object.freeze({surface:"HO" as const,actorId:actor.userId,environment:"staging" as const,epoch:0});
  const route=checklistCapabilityRequest(context);
  const forwarded=new Headers(incoming);
  forwarded.set(checklistExpectedPrincipalHeader,actor.userId);
  forwarded.delete("idempotency-key");
  const response=await handleChecklistConfiguration(new Request("https://ho.staging.pinohouse.art"+route.url,{method:"GET",headers:forwarded}),env);
  if(response.status!==200)return null;
  const envelope:unknown=await response.json();
  if(!envelope||typeof envelope!=="object"||Object.keys(envelope).length!==1||!Object.hasOwn(envelope,"data"))return null;
  const proof=decodeChecklistCapability((envelope as {data:unknown}).data,context);
  return proof.surface==="HO"?Object.freeze({context,proof}):null;
 }catch{return null;}
}
