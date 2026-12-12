/** PAP-2706: pure navigation allowlist. This does not grant data access. */
export function hoProductionModuleKeys(accessReads:boolean,productPlans:boolean,bills=false,learning:{missions:boolean;paths:boolean}={missions:false,paths:false},globalTerms=false,termWeeks=false):readonly ("centers"|"users"|"roles"|"audits"|"productPlans"|"bills"|"missions"|"paths"|"globalTerms"|"termWeeks")[]{
 return ["centers",...(accessReads?["users","roles","audits"] as const:[]),...(productPlans?["productPlans"] as const:[]),...(bills?["bills"] as const:[]),...(learning.missions?["missions"] as const:[]),...(learning.paths?["paths"] as const:[]),...(globalTerms?["globalTerms"] as const:[]),...(termWeeks?["termWeeks"] as const:[])];
}
