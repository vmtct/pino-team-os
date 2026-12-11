"use client";
import {createContext,useContext,type ReactNode} from "react";
import type {PayrollPiiReviewPort} from "@/lib/payroll-pii-m1-fixture";
const M11PayrollPhaseRContext=createContext(false);
export const useM11PayrollPhaseR=()=>useContext(M11PayrollPhaseRContext);
export function M11PayrollPhaseRProvider({children}:{children:ReactNode}){return <M11PayrollPhaseRContext.Provider value={true}>{children}</M11PayrollPhaseRContext.Provider>;}
const PayrollPiiReviewContext=createContext<PayrollPiiReviewPort|undefined>(undefined);
export const usePayrollPiiReview=()=>useContext(PayrollPiiReviewContext);
export function PayrollPiiReviewProvider({port,children}:{port:PayrollPiiReviewPort;children:ReactNode}){
 return <PayrollPiiReviewContext.Provider value={port}>{children}</PayrollPiiReviewContext.Provider>;
}
