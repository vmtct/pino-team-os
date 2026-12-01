/** PAP-2476: only the explicit linked contact field from an authorized Parent read.
 * The old mask field is never treated as authority for plaintext, and chooser
 * consumers may continue to project only their existing masked fields. */
export type ParentContactDisplay=Readonly<{state:"AVAILABLE";type:"PHONE"|"EMAIL";value:string}>;
export function parseParentContactDisplay(raw:unknown,expectedType?:unknown):ParentContactDisplay|null{
 if(!raw||typeof raw!=="object"||Array.isArray(raw))return null;
 const row=raw as Record<string,unknown>;
 if(Object.keys(row).some(k=>!["state","type","value"].includes(k))||row.state!=="AVAILABLE"||
    (row.type!=="PHONE"&&row.type!=="EMAIL")||(expectedType!==undefined&&row.type!==expectedType)||
    typeof row.value!=="string"||row.value!==row.value.trim()||!row.value||
    [...row.value].some(c=>{const n=c.charCodeAt(0);return n<32||n===127||c==="•"||c==="*";}))return null;
 if(row.type==="PHONE"&&!/^\+[1-9]\d{6,14}$/.test(row.value))return null;
 if(row.type==="EMAIL"&&(row.value.length>320||row.value!==row.value.toLowerCase()||!/^\S+@[^\s@]+\.[^\s@]+$/.test(row.value)||row.value.split("@").length!==2))return null;
 return {state:"AVAILABLE",type:row.type,value:row.value};
}
