/** PAP-2821: M1-B synthetic Academy state only. Real identity and scope must be
 * verified by the native server route and Core/TOS context before mounting.
 * This port cannot issue qualifications, create assignments or invoke a business API.
 */
import type {AcademyPort} from "./contract";
import {createPreviewAcademy} from "./synthetic-review-adapter";
import {matchesAcademyScope,type AcademyStageProof,type AcademyVerifiedActor} from "@/lib/pap2821-academy-stage-admission";
type Store={getItem(k:string):string|null;setItem(k:string,v:string):void};
export function createAcademyM1BPort(proof:AcademyStageProof|undefined,actor:AcademyVerifiedActor|null,centerId:string,origin:string,store:Store):AcademyPort|undefined{
 if(origin!=="https://tos.staging.pinohouse.art"||!proof||!matchesAcademyScope(proof,actor,centerId))return undefined;
 const prefix=["PAP2821","synthetic",proof.actorId,proof.staffMemberId,proof.centerId].join(":")+":";
 return createPreviewAcademy({getItem:key=>store.getItem(prefix+key),setItem:(key,value)=>store.setItem(prefix+key,value)});
}
