import type { Visual } from "./visual";
type Plot = {key:string|undefined;pot:string;mutation:string;phase:string};
export function makeScene(v:Visual,slots:Plot[],bag:Record<string,number>,previewGarden:boolean,weather:boolean,gift:boolean):{entries:unknown[]};
export function mountHarvest(canvas:HTMLCanvasElement,v:Visual,scene:ReturnType<typeof makeScene>,ready:()=>void,failed:(error:unknown)=>void):()=>void;
