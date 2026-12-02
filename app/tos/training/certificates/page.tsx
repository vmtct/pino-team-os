import {TosStaffTrainingServerPageCandidate} from "@/app/components/tos-vnext/TosStaffTrainingServerPageCandidate";
export const dynamic="force-dynamic";
export default function TrainingPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}){
 return <TosStaffTrainingServerPageCandidate tab="certificates" searchParams={searchParams}/>;
}
