// PAP-2439 / PAP-759: synthetic M1 review only. Not a server command or persistence contract.
export type BypassClassContext = Readonly<{centerId:string;occurrenceId:string;classId:string;actorId:string;actorLabel:string}>;
export type BypassEvent = Readonly<BypassClassContext & {kind:"BYPASS";eventId:string;occurredAt:string}>;
export type OpeningFact = Readonly<{centerId:string;occurrenceId:string;classId:string;openedAt:string}>;
export type BypassLedger = readonly BypassEvent[];
const valid=(c:BypassClassContext)=>[c.centerId,c.occurrenceId,c.classId,c.actorId,c.actorLabel].every(v=>typeof v==="string"&&v.trim().length>0);
const same=(a:BypassClassContext,b:BypassClassContext)=>a.centerId===b.centerId&&a.occurrenceId===b.occurrenceId&&a.classId===b.classId&&a.actorId===b.actorId&&a.actorLabel===b.actorLabel;
const subject=(a:Pick<BypassClassContext,"centerId"|"occurrenceId"|"classId">,b:Pick<BypassClassContext,"centerId"|"occurrenceId"|"classId">)=>a.centerId===b.centerId&&a.occurrenceId===b.occurrenceId&&a.classId===b.classId;
export function recordFixtureBypass(ledger:BypassLedger,context:BypassClassContext,authorized:BypassClassContext,input:Readonly<{confirmed:boolean;eventId:string;occurredAt:string}>,opening:OpeningFact|null):BypassLedger {
 if(!valid(context)||!same(context,authorized))throw Error("WRONG_CONTEXT");
 if(!input.confirmed)return ledger;
 if(!input.eventId.trim()||!Number.isFinite(Date.parse(input.occurredAt)))throw Error("INVALID_EVENT");
 const prior=ledger.find(event=>event.eventId===input.eventId);
 if(prior){if(!same(prior,context)||prior.occurredAt!==input.occurredAt)throw Error("EVENT_CONFLICT");return ledger;}
 if(opening){if(!subject(opening,context))throw Error("WRONG_OPENING");return ledger;}
 return [...ledger,{...context,kind:"BYPASS",eventId:input.eventId,occurredAt:input.occurredAt}];
}
export function projectFixtureBypass(ledger:BypassLedger,scope:Pick<BypassClassContext,"centerId"|"occurrenceId"|"classId">,opening:OpeningFact|null) {
 if(opening&&!subject(opening,scope))throw Error("WRONG_OPENING");
 const history=ledger.filter(event=>subject(event,scope)).map(event=>({...event}));
 return {openingState:opening?"OPEN" as const:"NOT_OPENED" as const,openedAt:opening?.openedAt??null,hasBypass:history.length>0,history};
}
