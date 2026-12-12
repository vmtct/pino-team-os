import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {BoWishRuntime} from "./BoWishRuntime";
export const dynamic="force-dynamic";
export default async function Page(){if((await headers()).get("host")?.toLowerCase().split(":")[0]!=="bo.staging.pinohouse.art")notFound();const {env}=await getCloudflareContext({async:true}) as unknown as {env:{APP_ENV?:string;BO_PERSON_WISH_REVERSAL_ADMISSION?:string}};return <BoWishRuntime personReversalAdmitted={env.APP_ENV==="staging"&&env.BO_PERSON_WISH_REVERSAL_ADMISSION==="enabled"}/>;}
