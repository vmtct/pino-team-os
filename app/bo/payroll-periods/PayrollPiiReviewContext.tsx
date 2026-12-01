"use client";
import {createContext,useContext,type ReactNode} from "react";
import type {PayrollPiiReviewPort} from "@/lib/payroll-pii-m1-fixture";
const PayrollPiiReviewContext=createContext<PayrollPiiReviewPort|undefined>(undefined);
export const usePayrollPiiReview=()=>useContext(PayrollPiiReviewContext);
export function PayrollPiiReviewProvider({port,children}:{port:PayrollPiiReviewPort;children:ReactNode}){
 return <PayrollPiiReviewContext.Provider value={port}>{children}</PayrollPiiReviewContext.Provider>;
}
