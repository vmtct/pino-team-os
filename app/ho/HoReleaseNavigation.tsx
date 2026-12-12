"use client";
// PAP-2706: navigation visibility only; server route and Core authorize every request.
import {createContext,useContext,type ReactNode} from "react";
const HoReleaseNavigation=createContext({productPlans:false,bills:false,learning:{missions:false,paths:false}});
export function HoReleaseNavigationProvider({productPlans,bills=false,learning={missions:false,paths:false},children}:{productPlans:boolean;bills?:boolean;learning?:{missions:boolean;paths:boolean};children:ReactNode}){return <HoReleaseNavigation.Provider value={{productPlans,bills,learning}}>{children}</HoReleaseNavigation.Provider>;}
export function useHoReleaseProductPlans(){return useContext(HoReleaseNavigation).productPlans;}
export function useHoReleaseBills(){return useContext(HoReleaseNavigation).bills;}

export function useHoReleaseLearning(){return useContext(HoReleaseNavigation).learning;}
