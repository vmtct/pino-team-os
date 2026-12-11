/** PAP-2706: pure navigation allowlist. This does not grant data access. */
export function hoProductionModuleKeys(accessReads:boolean,productPlans:boolean):readonly ("centers"|"users"|"roles"|"audits"|"productPlans")[]{
 return ["centers",...(accessReads?["users","roles","audits"] as const:[]),...(productPlans?["productPlans"] as const:[])];
}
