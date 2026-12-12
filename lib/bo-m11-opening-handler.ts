/** Existing Core evidence transport, plus exact native release and independent actor proof. */
import {M11_OPENING_PAGE,M11_OPENING_ACTOR,M11_OPENING_REVIEW,m11OpeningApi,m11OpeningReviewBody} from "./bo-m11-opening-contract";
import {decideM11BoNativeRequest} from "./bo-m11-native-be";
import {authorizeM11BoOperations} from "./bo-m11-workforce-auth";
import {authorizeBoShell,BoShellGateError} from "./bo-shell-gate";
import {teamCredential,TeamAuthError} from "./team-auth";
import {handleBoOpeningEvidence} from "./bo-opening-evidence-handler";
import {parseEvidenceRow,parseEvidenceDetail} from "./bo-opening-evidence-api";
import type {BoReadEnv} from "./bo-read-handler";
const err=(status:number,code:string)=>Response.json({error:{code}},{status,headers:{"cache-control":"private, no-store"}});
export async function handleM11OpeningEvidence(request:Request,env:BoReadEnv,parts:string[]):Promise<Response>{
 const u=new URL(request.url),scope=m11OpeningApi(u,request.method);
 if(!scope||u.pathname!=="/api/bo/opening-evidence"+(parts.length?"/"+parts.join("/"):"")||decideM11BoNativeRequest(request,env)?.kind!=="bo-native-api")return err(404,"PLATFORM_NOT_FOUND");
 let payload:ReturnType<typeof m11OpeningReviewBody>|null=null;
 if(scope.kind==="review"){try{const raw=await request.clone().text();if(raw.length>8192)throw Error();payload=m11OpeningReviewBody(JSON.parse(raw));}catch{return err(400,"INVALID_OPENING_EVIDENCE_REQUEST");}}
 const centerId=payload?.centerId??scope.centerId;if(!centerId)return err(400,"INVALID_OPENING_EVIDENCE_REQUEST");
 const prove=async()=>{await authorizeM11BoOperations(request.headers,env,M11_OPENING_PAGE,centerId);const actor=await authorizeBoShell(request.headers,env),credential=await teamCredential(request,env,"BO");if(!actor.staffMemberId||actor.userId!==request.headers.get(M11_OPENING_ACTOR)||credential.kind!=="password"||payload&&!actor.permissionKeys.includes(M11_OPENING_REVIEW))throw new BoShellGateError(403,"Opening authority changed");return actor;};
 let dispatched=false;try{
 const actor=await prove();dispatched=Boolean(payload);
 const result=await handleBoOpeningEvidence(request,env,parts);if(!result.ok)return result;
 const fresh=await prove();if(fresh.userId!==actor.userId||fresh.staffMemberId!==actor.staffMemberId)return err(dispatched?503:403,"OPENING_AUTHORITY_CHANGED");
 if(scope.kind==="photo")return result;
 const data=(await result.clone().json() as {data?:unknown}).data;
 if(payload){const receipt=data as {outcome?:string;event?:{version?:number;round_id?:string;verdict?:string}};
  if(!receipt||!["CREATED","REPLAYED"].includes(receipt.outcome??"")||receipt.event?.version!==payload.expectedVersion+1||receipt.event.round_id!==payload.roundId||receipt.event.verdict!==payload.verdict)return err(503,"OPENING_REVIEW_OUTCOME_UNVERIFIED");
  const readUrl=u.origin+"/api/bo/opening-evidence/"+scope.subjectType+"/"+scope.receiptId+"?centerId="+centerId;
  const h=new Headers(request.headers);h.delete("content-type");h.delete("content-length");const read=await handleBoOpeningEvidence(new Request(readUrl,{headers:h}),env,[scope.subjectType!,scope.receiptId!]);
  if(!read.ok)return err(503,"OPENING_REVIEW_OUTCOME_UNVERIFIED");
  const actual=parseEvidenceDetail((await read.json() as {data?:unknown}).data,centerId,scope.subjectType!,scope.receiptId!);
  if(!actual.history.some(e=>e.version===payload!.expectedVersion+1&&e.roundId===payload!.roundId&&e.kind==="REVIEW"&&e.verdict===payload!.verdict))return err(503,"OPENING_REVIEW_OUTCOME_UNVERIFIED");
  const final=await prove();if(final.userId!==actor.userId||final.staffMemberId!==actor.staffMemberId)return err(503,"OPENING_REVIEW_OUTCOME_UNVERIFIED");
 }else if(scope.kind==="detail"){parseEvidenceDetail(data,centerId,scope.subjectType!,scope.receiptId!);}
 else{const page=data as {rows?:unknown[];total?:number}|null,limit=Number(u.searchParams.get("limit")??"25");if(!page||!Array.isArray(page.rows)||page.rows.length>limit||!Number.isSafeInteger(page.total)||page.total!<page.rows.length)throw Error("Invalid evidence list");const rows=page.rows.map(row=>parseEvidenceRow(row,centerId));if(new Set(rows.map(r=>r.subjectType+":"+r.openingReceiptId)).size!==rows.length)throw Error("Duplicate evidence receipt");}
 return result;
 }catch(e){return err(dispatched?503:e instanceof BoShellGateError||e instanceof TeamAuthError?e.status:502,dispatched?"OPENING_REVIEW_OUTCOME_UNVERIFIED":"OPENING_SCOPE_UNVERIFIED");}
}
