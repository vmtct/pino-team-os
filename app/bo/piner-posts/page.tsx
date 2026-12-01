import { getCloudflareContext } from "@opennextjs/cloudflare";
import { headers } from "next/headers";
import { forbidden,notFound } from "next/navigation";
import { BoPostsTdd } from "./BoPostsDraftEntry";
import { parseNativePostQuery } from "./native-post-query";
import type {BoReadEnv} from "@/lib/bo-read-handler";
import {configuredPostStageReview,validPostStageQuery,type DirectStageEnv} from "./direct-stage-review";
import {authorizePostStageReview} from "./direct-stage-review.server";
import {DirectPostStageReview} from "./DirectPostStageReview";
export const dynamic = "force-dynamic";
export default async function PinerPostsPage({searchParams}:{searchParams:Promise<Record<string,string|string[]|undefined>>}) {
 const incoming=new Headers(await headers());
 const {env}=await getCloudflareContext({async:true}) as unknown as {env:BoReadEnv&DirectStageEnv};
 const staging=env.APP_ENV==="staging"&&incoming.get("host")==="bo.staging.pinohouse.art";
 if(!staging)notFound();
 const params=new URLSearchParams();
 for(const [k,v] of Object.entries(await searchParams)){if(typeof v==="string")params.append(k,v);else if(Array.isArray(v))for(const item of v)params.append(k,item);}
 if(env.BO_POST_DIRECT_M1_REVIEW==="enabled"){
  const cfg=configuredPostStageReview(env,incoming.get("host")??"");
  if(!cfg)forbidden();
  const proof=await authorizePostStageReview(incoming,env).catch(()=>forbidden());
  if(proof){
   if(!validPostStageQuery(params,cfg.centerId))notFound();
   return <DirectPostStageReview proof={proof}/>;
  }
 }
 const query=parseNativePostQuery(params);
 if(!query)notFound();
 return <BoPostsTdd/>;
}
