"use client";
// PAP-2706: navigation visibility only; server route and Core authorize every request.
import {createContext,useContext,type ReactNode} from "react";
const HoReleaseNavigation=createContext({productPlans:false,bills:false,globalTerms:false,termWeeks:false,diaries:false,learningSpaces:false,staffs:false,learning:{missions:false,paths:false}});
export function HoReleaseNavigationProvider({productPlans,bills=false,globalTerms=false,termWeeks=false,diaries=false,learningSpaces=false,staffs=false,learning={missions:false,paths:false},children}:{productPlans:boolean;bills?:boolean;globalTerms?:boolean;termWeeks?:boolean;diaries?:boolean;learningSpaces?:boolean;staffs?:boolean;learning?:{missions:boolean;paths:boolean};children:ReactNode}){return <HoReleaseNavigation.Provider value={{productPlans,bills,globalTerms,termWeeks,diaries,learningSpaces,staffs,learning}}>{children}</HoReleaseNavigation.Provider>;}
export function useHoReleaseProductPlans(){return useContext(HoReleaseNavigation).productPlans;}
export function useHoReleaseBills(){return useContext(HoReleaseNavigation).bills;}

export function useHoReleaseGlobalTerms(){return useContext(HoReleaseNavigation).globalTerms;}
export function useHoReleaseLearning(){return useContext(HoReleaseNavigation).learning;}

export function useHoReleaseTermWeeks(){return useContext(HoReleaseNavigation).termWeeks;}

export function useHoReleaseDiaries(){return useContext(HoReleaseNavigation).diaries;}

export function useHoReleaseLearningSpaces(){return useContext(HoReleaseNavigation).learningSpaces;}

export function useHoReleaseStaff(){return useContext(HoReleaseNavigation).staffs;}
