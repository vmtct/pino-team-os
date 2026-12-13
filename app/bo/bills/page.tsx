import {headers} from "next/headers";
import {notFound} from "next/navigation";
import {BoBillsTdd} from "./BoBillsTdd";
/** PAP-2750: shared staff pilot uses the existing native Bills route.
 * M1 synthetic review remains local tooling, not an operational route. */
export default async function Page(){
 const incoming=await headers(),host=(incoming.get("host")??"").toLowerCase().split(":")[0];
 if(host!=="bo.staging.pinohouse.art")notFound();
 return <BoBillsTdd/>;
}
