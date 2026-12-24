/** Decide only the next visual phase. The host rechecks the current Visit,
 * policy and presence before painting. No choice is cached here. */
export type OfferReadiness = "pending" | "ready" | "empty" | "resolved";
export const GIFT_GRACE_MS = 2000;

// Two Staging captures needed ~4.7s and ~7.7s after Welcome to decode live offers.
// Never extend an unmounted reader or delay the next queued event.
export const LIVE_GIFT_GRACE_MS = 10000;

export function welcomeExit(readiness:OfferReadiness, elapsedAfterWelcome:number, singleLiveVisit=false){
 const limit=singleLiveVisit?LIVE_GIFT_GRACE_MS:GIFT_GRACE_MS;
 if(readiness==="ready")return "dressing";
 if(readiness==="pending" && elapsedAfterWelcome<limit)return "wait";
 return "handoff";
}

export function waitForWelcomeFrame(canonical:boolean, arrival:boolean, phase:string|undefined, ready:boolean){
 return canonical && arrival && (phase==="performance" || phase==="handoff") && !ready;
}

// The live chooser already owns the screen outside the arrival queue.
// Replaying the Welcome handoff here hides a pending choice for 1.8 seconds.
export function finishGiftScene<T extends {id:string;phase:string}>(queue:T[], id:string, live:boolean):T[]{
 const head=queue[0];
 if(!head || head.id!==id || head.phase!=="dressing")return queue;
 return live?queue.slice(1):[{...head,phase:"handoff"},...queue.slice(1)];
}
