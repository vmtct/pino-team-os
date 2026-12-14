/** PAP-1431/PAP-1432: one primary and at most one explicitly configured additional Center.
 * Presentation admission only. Each selected Center must still pass authoritative Core scope checks.
 */
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const fixture="00000000-0000-7000-8000-000000000002";
export function selectCameraRuntimeCenter(primary:unknown,additional:unknown,requested:unknown,identities:readonly string[]):string|null{
 const valid=(v:unknown):v is string=>typeof v==="string"&&uuid7.test(v)&&v!==fixture&&!identities.includes(v);
 if(!valid(primary))return null;
 if(additional!==undefined&&(!valid(additional)||additional===primary))return null;
 if(requested===primary)return primary;
 return typeof additional==="string"&&requested===additional?additional:null;
}
