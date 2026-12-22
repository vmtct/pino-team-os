import {ArrivalDesk} from "./arrival-desk";
import {getCloudflareContext} from "@opennextjs/cloudflare";
import {headers} from "next/headers";
import {authorizeTosV4Staging,type TosV4GateEnv} from "@/lib/tos-v4-staging-gate";

async function admittedCenters():Promise<string[]>{
 const request=new Headers(await headers());
 if(request.get("host")!=="tos.staging.pinohouse.art")return [];
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:TosV4GateEnv};
 if(env.APP_ENV!=="staging")return [];
 const staff=await authorizeTosV4Staging(request,env);
 return Array.isArray(staff.centers)?staff.centers.flatMap(c=>typeof c?.id==="string"&&c.id?[c.id]:[]):[];
}
export default async function Page(){
 // Existing Arrival must stay available if the optional Garden admission is unavailable.
 return <ArrivalDesk gardenCenters={await admittedCenters().catch(()=>[])}/>;
}
