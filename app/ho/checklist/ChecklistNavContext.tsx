"use client";
import {createContext,type ReactNode} from "react";
/** Presentation visibility only, server authorization remains authoritative. */
export const ChecklistNavContext=createContext(false);

/** Named client boundary: the server layout passes only serializable visibility. */
export function ChecklistNavProvider({enabled,children}:{enabled:boolean;children?:ReactNode}){
 return <ChecklistNavContext.Provider value={enabled}>{children}</ChecklistNavContext.Provider>;
}
