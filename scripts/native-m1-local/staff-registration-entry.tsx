/** PAP-2488: native Staff registration view, offline presentation only. */
import { createRoot } from "react-dom/client";
import "../../app/globals.css";
import StaffRegistrationPage from "@/app/staff/register/page";
import {StaffRegistrationReviewContext} from "@/app/staff/register/staff-registration-review-fixture";
import { isStaffRegistrationLocalReview } from "@/lib/staff-registration-gender";
if(!isStaffRegistrationLocalReview(location.origin,location.pathname,location.search,location.hash,self.origin))throw Error("Exact local sandbox required");
createRoot(document.getElementById("root")!).render(<StaffRegistrationReviewContext.Provider value={true}><StaffRegistrationPage/></StaffRegistrationReviewContext.Provider>);
