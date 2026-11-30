export type Program = "house" | "mytime";
export type Tab = "home" | "grid" | "reels" | "community";
export type PinerRoute = {kind:"launcher"} | {kind:"member"; space:Program; tab:Tab};
export type AnonymousAdapter = Readonly<{
  state:"unauthenticated"; actor:null; center:null;
  children:readonly []; posts:readonly []; media:readonly []; grants:readonly [];
}>;
export declare const PROGRAMS: Readonly<Record<Program, {key:Program; label:string; tagline:string; path:string}>>;
export declare const TABS: readonly Tab[];
export function routeFor(space:Program, tab?:Tab):string;
export function parseRoute(path:string):PinerRoute | null;
export function getShellAdapter():AnonymousAdapter;
