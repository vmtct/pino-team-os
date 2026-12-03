"use client";
import type {ReactNode} from "react";
import {StaffRegistrationReviewContext} from "./staff-registration-review-fixture";
import styles from "./StaffRegistrationStageProvider.module.css";
/** Same approved renderer and noncredential fixture as native local M1A. */
export function StaffRegistrationStageProvider({children}:{children:ReactNode}){
 return <StaffRegistrationReviewContext.Provider value={true}><div className={styles.review} data-staff-registration-stage-review="1">{children}</div></StaffRegistrationReviewContext.Provider>;
}
