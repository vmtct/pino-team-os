import {createRoot} from "react-dom/client";
import {StudentHouseLocalReception} from "./pap2768-student-house-reception";
import {ReceptionWelcome, type WelcomePort} from "@/app/components/tos-vnext/ReceptionWelcome";
import "./pap2768-student-house-review.css";
if(location.origin!=="http://127.0.0.1:12958"||location.pathname!=="/tos/reception/overview"||self.origin!=="null")throw Error("Local preview only");
const port:WelcomePort={
 active:true,
 async lookup(number){return number.endsWith("111")?{kind:"found",masked:"M••• A••",token:"fixture"}:number.endsWith("222")?{kind:"ambiguous"}:{kind:"new"}},
 async receive(input){if(!input.consent||(!input.name&&!input.token))throw Error("Invalid fixture");}
};
createRoot(document.getElementById("root")!).render(<StudentHouseLocalReception welcome={<ReceptionWelcome port={port}/>}/>);