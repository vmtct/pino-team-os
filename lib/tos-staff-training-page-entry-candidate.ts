import type {TrainingPageTab} from "./tos-staff-training-page-candidate";
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function trainingPageEntry(tab:TrainingPageTab,query:Record<string,string|string[]|undefined>,host:string|null){
 if(host!=="tos.staging.pinohouse.art"||tab!=="progress"&&tab!=="certificates")return null;
 const center=query.centerId;
 if(Object.keys(query).length!==1||typeof center!=="string"||!uuid.test(center))return null;
 return new URL("/tos/training/"+tab+"?"+new URLSearchParams({centerId:center}),"https://tos.staging.pinohouse.art");
}
