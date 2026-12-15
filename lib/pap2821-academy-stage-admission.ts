/** PAP-2821. Feature-specific M1-B fixture admission, AFTER the existing authenticated Core/TOS context gate.
 * No auth credential minting, ACL grant, environment changes or real business persistence.
 * The native route keeper must call this server-side with actual verified actor and selected Center.
 */
import type {ModuleCode} from "../app/components/tos-vnext/academy/contract";
export type AcademyStageEnv=Readonly<{APP_ENV?:string;PAP2821_ACADEMY_M1B?:string;PAP2821_ACADEMY_QA_ACTOR_ID?:string;PAP2821_ACADEMY_QA_STAFF_ID?:string;PAP2821_ACADEMY_QA_CENTER_ID?:string}>;
export type AcademyStageProof=Readonly<{actorId:string;staffMemberId:string;centerId:string;fixture:"PAP2821-ACADEMY-M1B";surface:"academy"}>;
export type AcademyVerifiedActor={userId?:unknown;staffMemberId?:unknown;founderMode?:unknown;centers?:unknown};
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;
const fixtureId=(x:unknown):x is string=>typeof x==="string"&&uuid.test(x)&&!x.startsWith("00000000-");
export function admitAcademyStage(env:AcademyStageEnv,host:string,actor:AcademyVerifiedActor|null,selectedCenter:string|null):AcademyStageProof|null{
 const actorId=env.PAP2821_ACADEMY_QA_ACTOR_ID,staffMemberId=env.PAP2821_ACADEMY_QA_STAFF_ID,centerId=env.PAP2821_ACADEMY_QA_CENTER_ID;
 if(env.APP_ENV!=="staging"||host!=="tos.staging.pinohouse.art"||env.PAP2821_ACADEMY_M1B!=="native-qa-review"||!fixtureId(actorId)||!fixtureId(staffMemberId)||!fixtureId(centerId)||new Set([actorId,staffMemberId,centerId]).size!==3)return null;
 if(!actor||actor.founderMode!==false||actor.userId!==actorId||actor.staffMemberId!==staffMemberId||selectedCenter!==centerId||!Array.isArray(actor.centers)||actor.centers.filter(c=>c&&typeof c==="object"&&c.id===centerId).length!==1)return null;
 return Object.freeze({actorId,staffMemberId,centerId,fixture:"PAP2821-ACADEMY-M1B",surface:"academy"});
}
export function matchesAcademyScope(proof:AcademyStageProof|undefined,actor:AcademyVerifiedActor|null,centerId:string):boolean{
 return !!proof&&proof.fixture==="PAP2821-ACADEMY-M1B"&&proof.surface==="academy"&&actor?.founderMode===false&&actor.userId===proof.actorId&&actor.staffMemberId===proof.staffMemberId&&centerId===proof.centerId&&Array.isArray(actor.centers)&&actor.centers.filter(c=>c&&typeof c==="object"&&c.id===centerId).length===1;
}
export type AcademyRoute="catalog"|ModuleCode;
const codes:readonly ModuleCode[]=["FND-01","FND-03","FND-04"];
export type AcademyCanonicalPath="/tos/training/academy"|"/tos/training/academy/fnd-01"|"/tos/training/academy/fnd-03"|"/tos/training/academy/fnd-04";
const academyPaths:Record<AcademyRoute,AcademyCanonicalPath>={catalog:"/tos/training/academy","FND-01":"/tos/training/academy/fnd-01","FND-03":"/tos/training/academy/fnd-03","FND-04":"/tos/training/academy/fnd-04"};
export function academyCanonicalPath(route:AcademyRoute):AcademyCanonicalPath{return academyPaths[route]}
export function resolveAcademyCanonicalPath(path:string):AcademyRoute|null{
 if(path==="/tos/training/academy")return "catalog";
 return codes.find(c=>academyCanonicalPath(c)===path)??null;
}
