import type {StaffCenterReviewService} from "../../staff/StaffRegistrationSection";
const roleId="STAFF-MOCK-ROLE",requestId="STAFF-DOSSIER-MOCK-001";
const obj=(v:unknown):Record<string,unknown>|null=>v!==null&&typeof v==="object"&&!Array.isArray(v)?v as Record<string,unknown>:null;
/** Isolated presentation only; no live account or transport. */
export function createStaffOneStepPreview(centerId:string,displayLabel=()=>"\u1ee8ng vi\u00ean m\u1eabu PINO"):StaffCenterReviewService{
  let pending=true;
  const receipts=new Map<string,{fingerprint:string;receipt:{registrationRequestId:string;status:string}}>();
  const scope=(id:string)=>{if(id!==centerId||!id)throw Error("Foreign synthetic Center");};
  return {
    async list(id,signal){scope(id);signal.throwIfAborted();return pending?[{id:requestId,centerId,displayLabel:displayLabel(),submittedAt:"2026-11-26T08:00:00.000Z",version:1}]:[];},
    async roles(id,signal){scope(id);signal.throwIfAborted();return [{id:roleId,displayName:"Staff (M1)"}];},
    async review(id,request,mode,body,key){
      scope(id);
      const raw=obj(body);
      if(request!==requestId||!key.trim()||!raw||raw.expectedVersion!==1)throw Error("Invalid synthetic review");
      if(mode==="approve"){
        const assignments=raw.assignments;
        const a=Array.isArray(assignments)&&assignments.length===1?obj(assignments[0]):null;
        const identity=obj(raw.pinoriaIdentity);
        if(Object.keys(raw).length!==3||!a||Object.keys(a).length!==3||a.roleId!==roleId||a.scopeType!=="CENTER"||a.scopeId!==centerId||!identity||Object.keys(identity).length!==1||identity.mode!=="CREATE_STAFF_ONLY_PERSON")throw Error("Invalid synthetic assignment");
      }else if(mode!=="reject"||Object.keys(raw).length!==2||typeof raw.reason!=="string"||!raw.reason.trim()||raw.reason.length>500)throw Error("Invalid synthetic rejection");
      const fingerprint=JSON.stringify([id,request,mode,body]),prior=receipts.get(key);
      if(prior){if(prior.fingerprint!==fingerprint)throw Error("Synthetic replay conflict");return {...prior.receipt};}
      if(!pending)throw Error("Already reviewed");
      const receipt={registrationRequestId:requestId,status:mode==="approve"?"APPROVED":"REJECTED"};
      pending=false;receipts.set(key,{fingerprint,receipt});return {...receipt};
    }
  };
}
