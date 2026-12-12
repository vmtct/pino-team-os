import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {notFound,forbidden} from "next/navigation";
import {authorizeHoProductionCentersForRender} from "@/lib/ho-production-render-auth.server";
import {HO_PRODUCTION_HOSTNAME,hoProductionNativeBeEnabled,hoProductionAccessReadsEnabled,type HoProductionAdmissionEnv} from "@/lib/ho-production-admission";
import {M11_HO_PATHS_PAGE,m11HoLearningPage,m11HoLearningPermissions} from "@/lib/ho-m11-learning-contract";
import { HoPaths } from "./HoPaths";
export default async function HoPathsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 if((await headers()).get("host")!==HO_PRODUCTION_HOSTNAME)return <HoPaths/>;
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:HoProductionAdmissionEnv};if(!hoProductionNativeBeEnabled(env))notFound();const q=new URLSearchParams();for(const [k,v] of Object.entries(await searchParams)){if(v===undefined)continue;if(typeof v!=="string")notFound();q.set(k,v);}if(!m11HoLearningPage(M11_HO_PATHS_PAGE,q))notFound();const actor=await authorizeHoProductionCentersForRender();if(!m11HoLearningPermissions("paths",actor.permissionKeys))forbidden();return <HoPaths productionActor={actor.userId} productionAccessReadOnly={hoProductionAccessReadsEnabled(env)}/>;
}
