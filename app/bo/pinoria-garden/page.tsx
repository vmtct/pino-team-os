import {headers} from "next/headers";
import {notFound} from "next/navigation";
import GardenManager from "./GardenManager";
export const dynamic="force-dynamic";
export default async function Page(){
 if((await headers()).get("host")?.toLowerCase()!=="bo.staging.pinohouse.art")notFound();
 return <GardenManager/>;
}
