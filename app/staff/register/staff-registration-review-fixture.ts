/** PAP-2488: one noncredential local-only Staff registration review fixture. */
import {createContext} from "react";
export const StaffRegistrationReviewContext=createContext(false);
export const STAFF_REGISTRATION_REVIEW_FIXTURE = Object.freeze({
  id: "STAFF-REGISTRATION-MOCK-001",
  centers: [{id:"STAFF-MOCK-CENTER",displayName:"C\u1ea7n Th\u01a1 \u00b7 M\u1eabu"}],
});
