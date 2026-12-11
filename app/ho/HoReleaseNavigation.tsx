"use client";
// PAP-2706: navigation visibility only; server route and Core authorize every request.
import {createContext,useContext,type ReactNode} from "react";
const HoReleaseNavigation=createContext(false);
export function HoReleaseNavigationProvider({productPlans,children}:{productPlans:boolean;children:ReactNode}){return <HoReleaseNavigation.Provider value={productPlans}>{children}</HoReleaseNavigation.Provider>;}
export function useHoReleaseProductPlans(){return useContext(HoReleaseNavigation);}
