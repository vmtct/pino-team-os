/** Decide only the next visual phase. The host rechecks the current Visit,
 * policy and presence before painting. No choice is cached here. */
export type OfferReadiness = "pending" | "ready" | "empty" | "resolved";
export const GIFT_GRACE_MS = 2000;

export function welcomeExit(readiness:OfferReadiness, elapsedAfterWelcome:number){
 if(readiness==="ready")return "dressing";
 if(readiness==="pending" && elapsedAfterWelcome<GIFT_GRACE_MS)return "wait";
 return "handoff";
}

export function waitForWelcomeFrame(canonical:boolean, arrival:boolean, phase:string|undefined, ready:boolean){
 return canonical && arrival && (phase==="performance" || phase==="handoff") && !ready;
}
