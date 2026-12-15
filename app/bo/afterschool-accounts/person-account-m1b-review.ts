/** PAP-2816 M1B review adapter. Real read rows, one explicit synthetic preview
 * create for a missing BO write contract; no persistent operation, no credentials.
 */
import {PERSON_ACCOUNT_M1B_CENTER,CANONICAL_PERSON_ID,type PersonAccountReadRow} from "@/lib/bo-person-account-read-contract";
import {loadPersonAccountReview,type ReaderSession,type AccountReviewRead,type PickerPerson} from "./person-account-m1b-reader";
import type {CreateRequest,PersonAccount,PersonCandidate,ReviewState} from "./person-account-review-model";
function candidate(p:PickerPerson):PersonCandidate{
 return{personId:p.personId,personVersion:p.personVersion,fullName:p.fullName??"—",age:p.age,mobileDisplay:p.mobileDisplay,mobileLastFour:p.mobileLastFour,roles:p.roles};
}
export function fromPersistedAccount(a:PersonAccountReadRow):PersonAccount{
 return {...candidate(a),status:a.account.status,createdAt:a.account.createdAt,createdBy:a.account.createdBy,loginReadiness:a.loginReadiness};
}
export function hostedReviewState(r:AccountReviewRead):ReviewState{
 return{centerId:PERSON_ACCOUNT_M1B_CENTER,accounts:r.accounts.map(fromPersistedAccount),candidates:r.candidates.map(candidate)};
}
export async function previewCreateAccount(session:ReaderSession,actorId:string,fixturePersonId:string|null,request:CreateRequest,signal:AbortSignal):Promise<PersonAccount>{
 if(!fixturePersonId||!CANONICAL_PERSON_ID.test(fixturePersonId)||request.personId!==fixturePersonId||
   Object.keys(request).length!==2||!Number.isSafeInteger(request.expectedPersonVersion)||request.expectedPersonVersion<1)throw Error("Exact synthetic Person required");
 const current=await loadPersonAccountReview(session,actorId,fixturePersonId,signal);
 const p=current.candidates.find(x=>x.personId===fixturePersonId);
 if(!current.canCreate||!p||p.personVersion!==request.expectedPersonVersion||current.accounts.some(x=>x.personId===p.personId))throw Error("Person unavailable or changed");
 signal.throwIfAborted();
 // The review result is transient UI state. No fabricated persisted audit receipt.
 return {...candidate(p),status:"ACTIVE",createdAt:null,createdBy:null,loginReadiness:{mobileVerified:false,credentialReady:false,ready:false},simulated:true};
}
