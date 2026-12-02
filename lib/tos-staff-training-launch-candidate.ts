import {trainingPageNavigation,type TrainingPageProof} from "./tos-staff-training-page-candidate";
import {trainingPageEntry} from "./tos-staff-training-page-entry-candidate";
import type {WorkforceContext} from "./workforce-api";

// Server proof is necessary; a client session, query or flag cannot grant launch.
export function staffTrainingLaunchHref(proof:TrainingPageProof|null,context:WorkforceContext|null,selectedCenter:string|null):string|null{
 if(!proof||!context||context.founderMode!==false||context.userId!==proof.actorId||context.staffMemberId!==proof.staffMemberId||selectedCenter!==proof.centerId||!Array.isArray(context.centers)||context.centers.filter(c=>c.id===selectedCenter).length!==1)return null;
 return trainingPageNavigation(proof,"progress")?.progress??null;
}
// Navigation continuation only, never a grant. Preserve the existing shared
// return-to parser for every other application.
export function safeStaffTrainingReturnTo(raw:string|null|undefined):string|null{
 if(!raw||raw.length>1024||/[\\\x00-\x20\x7f#]/.test(raw))return null;
 const at=raw.indexOf("?");if(at<0)return null;
 const path=raw.slice(0,at);
 const tab=path==="/tos/training/progress"?"progress":path==="/tos/training/certificates"?"certificates":null;
 if(!tab)return null;
 const query=new URLSearchParams(raw.slice(at+1));
 if(query.size!==1||query.getAll("centerId").length!==1)return null;
 const url=trainingPageEntry(tab,Object.fromEntries(query),"tos.staging.pinohouse.art");
 return url?url.pathname+url.search:null;
}
