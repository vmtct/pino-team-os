import {getCloudflareContext} from "@opennextjs/cloudflare";
import {handleNativeWishReversalIngressCandidate} from "@/lib/person-pls-wish-bo-reversal-ingress-candidate";
export const dynamic="force-dynamic";
export async function POST(r:Request){const {env}=await getCloudflareContext({async:true});return handleNativeWishReversalIngressCandidate(r,env as unknown as Parameters<typeof handleNativeWishReversalIngressCandidate>[1]);}
