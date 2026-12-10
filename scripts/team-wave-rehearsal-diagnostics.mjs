/** PAP-2643: failure receipts contain only static stage/endpoint labels and
 * validated HTTP status. Never emit exception messages, response bodies,
 * credentials, SQL, identities, stack traces or assertion operands. */
import assert from 'node:assert/strict';
import {CensusReadError} from './team-wave-legacy-recovery-census.mjs';
const stages=new Set([
 'PROTECTED_CONTEXT','PROVIDER_CUSTODY','FOUNDER_CUSTODY','ISSUE_CONTEXT','ADAPTER_SETUP',
 'BASELINE_INITIAL_ADMISSION','BASELINE_CANDIDATE_EVIDENCE',
 ...['BASELINE_FIRST','BASELINE_RECHECK'].flatMap(p=>['FETCH','PINS','BINDINGS','INGRESS','CONFIG'].map(s=>p+'_'+s)),
 'CANONICAL_MAIN','CANONICAL_CORE','CANONICAL_EVALUATOR','CANONICAL_CORE_RECOVERY','CANONICAL_TEAM_RECOVERY',
 'BASELINE_RECHECK_ADMISSION','BASELINE_COMPARE','INVENTORY_INITIAL','PACKAGE_REOPEN','PROVIDER_ADAPTER_PREPARE',
 'LIFECYCLE_INPUT','LIFECYCLE_INVENTORY','LIFECYCLE_CUSTODY','LIFECYCLE_PREARM_PERIMETER','LIFECYCLE_PREARM_ADMISSION',
 'PRIVATE_LIFECYCLE','LIFECYCLE_ARM','LIFECYCLE_TARGET_CREATE','LIFECYCLE_CALLER_CREATE',
 'LIFECYCLE_PROVIDER_READBACK','LIFECYCLE_WORKER_SOURCE','LIFECYCLE_TRANSPORT_SETUP',
 'LIFECYCLE_PRIVATE_ADMISSION','LIFECYCLE_BOUNDARY','LIFECYCLE_ASSETS','LIFECYCLE_FOUNDER_READS',
 'LIFECYCLE_TRANSPORT_FINALIZE','LIFECYCLE_POST_WORKER','LIFECYCLE_POST_PROVIDER','LIFECYCLE_POST_PERIMETER',
 'LIFECYCLE_CLEANUP_RESOURCE','LIFECYCLE_CLEANUP_PERIMETER','LIFECYCLE_CLEANUP_JOURNAL','LIFECYCLE_FINAL_EVIDENCE',
 'QUALIFIED_RECEIPT_WRITE'
]);
const endpoints=new Set(['TEAM_DEPLOYMENTS','CORE_DEPLOYMENTS','EVALUATOR_DEPLOYMENTS','TEAM_VERSION','CORE_VERSION','TEAM_SUBDOMAIN','SCRIPT_INVENTORY','DOMAIN_INVENTORY','ROUTE_INVENTORY','D1_INVENTORY']);
const reasons=new Set(['TRANSPORT','HTTP_STATUS','INVALID_JSON','PROVIDER_ENVELOPE']);
export function assertRehearsalStage(stage){assert.ok(stages.has(stage),'unknown diagnostic stage');return stage;}
class SafeProviderReadError extends Error{
 constructor(endpoint,reason,status=null){
  super('SAFE_PROVIDER_READ_HOLD');assert.ok(endpoints.has(endpoint)&&reasons.has(reason));
  this.endpoint=endpoint;this.reason=reason;this.httpStatus=Number.isInteger(status)&&status>=100&&status<=599?status:null;
 }
}
export async function readSanitizedProviderEnvelope(endpoint,request){
 assert.ok(endpoints.has(endpoint));let response,body;
 try{response=await request();}catch{throw new SafeProviderReadError(endpoint,'TRANSPORT');}
 if(response?.ok!==true)throw new SafeProviderReadError(endpoint,'HTTP_STATUS',response?.status);
 try{body=await response.json();}catch{throw new SafeProviderReadError(endpoint,'INVALID_JSON',response.status);}
 if(body?.success!==true||!Object.hasOwn(body,'result'))throw new SafeProviderReadError(endpoint,'PROVIDER_ENVELOPE',response.status);
 return body;
}
export function makeRehearsalFailureReceipt({stage,error,run,source}){
 assertRehearsalStage(stage);
 const receipt={schemaVersion:1,kind:'SANITIZED_PRIVATE_REHEARSAL_FAILURE',status:'HOLD',stage,run:/^[1-9][0-9]*$/.test(run??'')?run:null,source:/^[0-9a-f]{40}$/.test(source??'')?source:null,qualified:false,releaseAuthorized:false};
 if(error instanceof SafeProviderReadError)receipt.provider={endpoint:error.endpoint,reason:error.reason,httpStatus:error.httpStatus};
 else if(error instanceof CensusReadError)receipt.recoveryCensus={reason:error.reason,httpStatus:error.httpStatus};
 else receipt.reason='GUARD_OR_OTHER_FAILURE';
 return receipt;
}
