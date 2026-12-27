type Flags={guests:boolean;workshop:boolean;posts:boolean;audit:boolean};
export type MenuHints={centerId:string;skip:Flags};
export function menuHints(centerId:string,raw:unknown):MenuHints{
 const data=(raw as {data?:{surface?:string;entitled?:boolean;boMenu?:Partial<Flags>&{centerId?:string}}}|null)?.data;
 const flags=data?.surface==="BO"&&data.entitled===true&&data.boMenu?.centerId===centerId?data.boMenu:undefined;
 // Negative hints only. Positive or missing hints still require live scoped checks.
 return {centerId,skip:{guests:flags?.guests===false,workshop:flags?.workshop===false,
  posts:flags?.posts===false,audit:flags?.audit===false}};
}
