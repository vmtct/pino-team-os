export type TrainingPageProof=Readonly<{actorId:string;staffMemberId:string;centerId:string}>;
export type TrainingPageTab="progress"|"certificates";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function trainingPageNavigation(proof:TrainingPageProof,tab:TrainingPageTab){
 if(!proof||![proof.actorId,proof.staffMemberId,proof.centerId].every(v=>typeof v==="string"&&uuid.test(v))||tab!=="progress"&&tab!=="certificates")return null;
 const q="?"+new URLSearchParams({centerId:proof.centerId}).toString();
 return Object.freeze({scopeKey:[proof.actorId,proof.staffMemberId,proof.centerId,tab].join(":"),home:"/tos"+q,progress:"/tos/training/progress"+q,certificates:"/tos/training/certificates"+q});
}
