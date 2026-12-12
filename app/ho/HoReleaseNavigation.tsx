"use client";
// PAP-2706: navigation visibility only; server route and Core authorize every request.
import {createContext,useContext,type ReactNode} from "react";
const HoReleaseNavigation=createContext({productPlans:false,bills:false});
export function HoReleaseNavigationProvider({productPlans,bills=false,children}:{productPlans:boolean;bills?:boolean;children:ReactNode}){return <HoReleaseNavigation.Provider value={{productPlans,bills}}>{children}</HoReleaseNavigation.Provider>;}
export function useHoReleaseProductPlans(){return useContext(HoReleaseNavigation).productPlans;}
export function useHoReleaseBills(){return useContext(HoReleaseNavigation).bills;}
