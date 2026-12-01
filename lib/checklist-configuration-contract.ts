/** PAP-2439. Strict client boundary for the actual Core configuration contract.
 * No network, permission or optimistic write is implied by these helpers. */
export type ChecklistMode="CHECK"|"CHECK_PHOTO";
export type ChecklistStatus="DRAFT"|"PUBLISHED"|"RETIRED";
export type CatalogItem=Readonly<{itemId:string;label:string;mode:ChecklistMode;status:ChecklistStatus;version:number}>;
export type ClassScope=Readonly<{centerId:string;runningClassId:string}>;
export type Assignment=Readonly<ClassScope&{version:number;itemIds:readonly string[]}>;
export type AssignmentConfiguration=Readonly<{assignment:Assignment;catalog:readonly CatalogItem[]}>;
type ItemInput=Readonly<Pick<CatalogItem,"label"|"mode"|"status">>;
const uuid=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
const isId=(v:unknown):v is string=>typeof v==="string"&&uuid.test(v);
const validVersion=(v:unknown,min:number):v is number=>typeof v==="number"&&Number.isSafeInteger(v)&&v>=min;
const isMode=(v:unknown):v is ChecklistMode=>v==="CHECK"||v==="CHECK_PHOTO";
const isStatus=(v:unknown):v is ChecklistStatus=>v==="DRAFT"||v==="PUBLISHED"||v==="RETIRED";
const isLabel=(v:unknown):v is string=>typeof v==="string"&&v===v.trim()&&v.length>0&&v.length<=200&&![...v].some(c=>c.charCodeAt(0)<32||c.charCodeAt(0)===127);
const object=(v:unknown):v is Record<string,unknown>=>v!==null&&typeof v==="object"&&!Array.isArray(v);
function requireValue(v:unknown):asserts v{if(!v)throw Error("CHECKLIST_CONFIGURATION_UNVERIFIED");}
function record(v:unknown,keys:readonly string[]):Record<string,unknown>{
 requireValue(object(v)&&Object.keys(v).length===keys.length&&keys.every(k=>Object.prototype.hasOwnProperty.call(v,k)));
 return v;
}
function input(value:unknown):ItemInput{
 const r=record(value,["label","mode","status"]);
 requireValue(isLabel(r.label)&&isMode(r.mode)&&isStatus(r.status));
 return {label:r.label,mode:r.mode,status:r.status};
}
export function parseCatalogItem(value:unknown):CatalogItem{
 const r=record(value,["itemId","label","mode","status","version"]);
 requireValue(isId(r.itemId)&&validVersion(r.version,1));
 return Object.freeze({itemId:r.itemId,version:r.version,...input({label:r.label,mode:r.mode,status:r.status})});
}
export function parseCatalog(value:unknown):readonly CatalogItem[]{
 requireValue(Array.isArray(value));
 const rows=(value as unknown[]).map(parseCatalogItem);
 requireValue(new Set(rows.map(r=>r.itemId)).size===rows.length);
 return Object.freeze(rows);
}
function orderedIds(value:unknown):readonly string[]{
 requireValue(Array.isArray(value));
 const ids:unknown[]=value;
 requireValue(ids.every(isId)&&new Set(ids).size===ids.length);
 return Object.freeze([...ids]);
}
export function parseAssignment(value:unknown,scope:ClassScope):Assignment{
 const r=record(value,["centerId","runningClassId","version","itemIds"]);
 requireValue(isId(scope.centerId)&&isId(scope.runningClassId)&&r.centerId===scope.centerId&&r.runningClassId===scope.runningClassId&&validVersion(r.version,0));
 const itemIds=orderedIds(r.itemIds);
 requireValue(r.version!==0||itemIds.length===0);
 return Object.freeze({...scope,version:r.version,itemIds});
}
export function parseAssignmentConfiguration(value:unknown,scope:ClassScope):AssignmentConfiguration{
 const r=record(value,["assignment","catalog"]),assignment=parseAssignment(r.assignment,scope),catalog=parseCatalog(r.catalog);
 const byId=new Map(catalog.map(i=>[i.itemId,i]));
 requireValue(assignment.itemIds.every(id=>byId.has(id))&&catalog.every(i=>i.status==="PUBLISHED"||assignment.itemIds.includes(i.itemId)));
 requireValue(assignment.itemIds.filter(id=>byId.get(id)?.status==="PUBLISHED"&&byId.get(id)?.mode==="CHECK_PHOTO").length<=10);
 return Object.freeze({assignment,catalog});
}
export function createCatalogCommand(value:ItemInput,requestKey:string){
 const body=input(value);
 requireValue(body.status!=="RETIRED"&&typeof requestKey==="string"&&requestKey===requestKey.trim()&&requestKey.length>=8&&requestKey.length<=160);
 return Object.freeze({method:"POST" as const,path:"ho/checklist",idempotencyKey:requestKey,body:Object.freeze(body)});
}
export function updateCatalogCommand(prior:CatalogItem,value:ItemInput){
 const old=parseCatalogItem(prior),body=input(value);
 requireValue(old.version<Number.MAX_SAFE_INTEGER&&old.status!=="RETIRED"&&!(old.status==="PUBLISHED"&&body.status==="DRAFT"));
 return Object.freeze({method:"PATCH" as const,path:"ho/checklist/"+old.itemId,body:Object.freeze({...body,expectedVersion:old.version})});
}
export function parseCatalogWrite(value:unknown,expected:ItemInput,prior?:CatalogItem):CatalogItem{
 const row=parseCatalogItem(value),body=input(expected);
 requireValue(row.label===body.label&&row.mode===body.mode&&row.status===body.status&&row.version===(prior?prior.version+1:1)&&(!prior||row.itemId===prior.itemId));
 return row;
}
export function assignmentCommand(state:AssignmentConfiguration,scope:ClassScope,selection:readonly string[]){
 const current=parseAssignmentConfiguration(state,scope),itemIds=orderedIds(selection),prior=current.assignment;
 const byId=new Map(current.catalog.map(i=>[i.itemId,i]));
 requireValue(prior.version<Number.MAX_SAFE_INTEGER&&itemIds.every(id=>{const row=byId.get(id);return row?.status==="PUBLISHED"||row?.status==="RETIRED"&&prior.itemIds.includes(id);}));
 requireValue(itemIds.filter(id=>byId.get(id)?.status==="PUBLISHED"&&byId.get(id)?.mode==="CHECK_PHOTO").length<=10);
 return Object.freeze({method:"PATCH" as const,path:"running-classes/"+scope.runningClassId+"/checklist",resource:Object.freeze({centerId:scope.centerId}),body:Object.freeze({itemIds,expectedVersion:prior.version})});
}
export function parseAssignmentWrite(value:unknown,scope:ClassScope,priorVersion:number,selection:readonly string[]):Assignment{
 const row=parseAssignment(value,scope),expected=orderedIds(selection);
 requireValue(validVersion(priorVersion,0)&&priorVersion<Number.MAX_SAFE_INTEGER&&row.version===priorVersion+1&&row.itemIds.length===expected.length&&row.itemIds.every((id,i)=>id===expected[i]));
 return row;
}
