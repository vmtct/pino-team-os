export type Item={id:string;revision:number;slot:string;src:string;name:string;x:number;y:number;rotation:number;scale:number}
export const regions=['Verdantia','Chromia','Aetheria','Terravia'] as const
export type Region=typeof regions[number]
export type Presentation={region:Region;catalog:Item[];layers:Item[];pina?:string}
export function warm(items:(Item|undefined)[]){
 for(const src of new Set(items.map(x=>x?.src)))if(src){const a=new Image;a.src=src;void a.decode().catch(()=>{})}
}
