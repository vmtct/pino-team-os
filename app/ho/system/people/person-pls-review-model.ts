/** PAP-2170 M1B: exact Person-bound synthetic PLS read projection only. */
export type PlsReviewState="positive"|"zero"|"unknown";
export type PlsReviewFixture=Readonly<{id:string;name:string;role:"Student"|"Parent";state:PlsReviewState}>;
export type PersonPlsReviewAdmission=readonly PlsReviewFixture[];
export const PLS_REVIEW_MODE="PAP2170_PERSON_PLS_M1B";
export const PLS_REVIEW_PERSON_IDS="PAP2170_QA_PERSON_IDS";
export const fixtureDefinitions=[
 {name:"QA PAP2482 Student 20261214-01",role:"Student",state:"positive"},
 {name:"QA PAP2476 Parent 20261214-01",role:"Parent",state:"zero"},
 {name:"QA PAP1195 Synthetic Guardian 20261215",role:"Parent",state:"unknown"}
] as const;
const uuid7=/^[0-9a-f]{8}-[0-9a-f]{4}-7[0-9a-f]{3}-[89ab][0-9a-f]{3}-[0-9a-f]{12}$/;
export function parseReviewIds(raw:unknown):string[]|null {
 if(typeof raw!=="string")return null;
 const ids=raw.split(",");
 return ids.length===3&&new Set(ids).size===3&&ids.every(id=>uuid7.test(id)&&!id.startsWith("00000000-0000-7000-8000-000000000"))?ids:null;
}
export function fixtureForPerson(admission:PersonPlsReviewAdmission|undefined,person:{id:string;name:unknown;roles:readonly string[]}):PlsReviewFixture|null{
 const fixture=admission?.find(f=>f.id===person.id);
 if(!fixture||fixture.name!==person.name||person.roles.length!==1||person.roles[0]!==fixture.role)return null;
 return fixture;
}
export const fixtureBalance=(state:PlsReviewState):number|null=>state==="positive"?120:state==="zero"?0:null;
