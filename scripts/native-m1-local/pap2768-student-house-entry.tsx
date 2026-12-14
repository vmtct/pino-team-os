/** PAP-2768 bounded native M1A, isolated sandbox. */
import {createRoot} from "react-dom/client";
import {StudentHouseNativeFixturePresentation} from "./pap2768-student-house-review";
import {StudentHouseLocalReception} from "./pap2768-student-house-reception";
import {PAP2768_RECEPTION_ROUTE,PAP2768_TV_ROUTE,isStudentHouseLocalReview} from "@/lib/pap2768-student-house-native-route";
import "./pap2768-student-house-review.css";
if(!isStudentHouseLocalReview(location.origin,self.origin,location.pathname,location.search,location.hash))throw Error("Local synthetic Student House review only");
createRoot(document.getElementById("root")!).render(location.pathname===PAP2768_RECEPTION_ROUTE?<StudentHouseLocalReception/>:<StudentHouseNativeFixturePresentation surface={location.pathname===PAP2768_TV_ROUTE?"TV":"STATION"} onHome={()=>location.assign("/tos")}/>);
