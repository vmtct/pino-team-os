/** PAP-2816 — Person Account M1-A typed, in-memory review model only.
 * No remote transport or persistence. The actor scope and expected version are
 * explicit, never inferred from a name/phone. M1-B uses the actual Core contract.
 */
export const PERSON_ACCOUNT_REVIEW_CENTER = "ACCOUNT-PII-MOCK-CENTER";
export const PERSON_ACCOUNT_REVIEW_SEED = "PAP2816-PERSON-ACCOUNT-MOCK-001";
export type Role = "Student" | "Parent" | "Guest" | "Staff";
export type AccountStatus = "ACTIVE" | "SUSPENDED" | "DISABLED";
export type PersonCandidate = {
  personId: string; personVersion: number; fullName: string; age: number | null;
  mobileDisplay: string | null; mobileLastFour?: string | null; roles: readonly Role[];
};
export type PersonAccount = PersonCandidate & {
  status: AccountStatus; loginReadiness: { mobileVerified: boolean; credentialReady: boolean; ready: boolean };
  createdAt: string | null; createdBy: string | null; simulated?: true;
};
export type ReviewState = { centerId: string; candidates: readonly PersonCandidate[]; accounts: readonly PersonAccount[] };
export type CreateRequest = { personId: string; expectedPersonVersion: number };
const scope = (centerId: string) => {
  if (centerId !== PERSON_ACCOUNT_REVIEW_CENTER) throw Error("Synthetic Center only");
};
const eligible = (p: PersonCandidate) => p.roles.some(r => r === "Student" || r === "Parent" || r === "Guest");
const readiness = (mobileVerified: boolean, credentialReady: boolean) => ({
  mobileVerified, credentialReady, ready: mobileVerified && credentialReady
});
export const roleLabels: Record<Role,string> = {Student:"Học viên",Parent:"Phụ huynh",Guest:"Khách",Staff:"Nhân sự"};
export const accountLabels: Record<AccountStatus,string> = {ACTIVE:"Hoạt động",SUSPENDED:"Tạm ngưng",DISABLED:"Vô hiệu hóa"};
export function readReviewState(centerId: string): ReviewState {
  scope(centerId);
  const existing: PersonCandidate[] = [
    {personId:"PERSON-MOCK-001",personVersion:1,fullName:"Nguyễn Phụ Huynh Mẫu",age:38,mobileDisplay:"+84000000000",roles:["Parent","Student"]},
    {personId:"PERSON-MOCK-002",personVersion:1,fullName:"Trần Học Viên Mẫu",age:12,mobileDisplay:null,roles:["Student"]},
    {personId:"PERSON-MOCK-003",personVersion:2,fullName:"Lê Khách Mẫu",age:null,mobileDisplay:"+84000000002",roles:["Guest"]},
  ];
  return {
    centerId,
    candidates:[
      ...existing,
      {personId:"PERSON-MOCK-004",personVersion:1,fullName:"Phạm Học Viên Mẫu",age:10,mobileDisplay:"+84000000004",roles:["Student","Guest","Staff"]},
      {personId:"PERSON-MOCK-005",personVersion:3,fullName:"Hoàng Phụ Huynh Mẫu",age:null,mobileDisplay:"+84000000005",roles:["Parent"]},
      {personId:"PERSON-MOCK-006",personVersion:1,fullName:"Vũ Nhân Sự Mẫu",age:null,mobileDisplay:null,roles:["Staff"]},
    ],
    accounts: existing.map((p,i) => ({...p,status:i===2?"SUSPENDED":"ACTIVE",loginReadiness:readiness(i===0,i===0),createdAt:"2026-12-14T03:00:00.000Z",createdBy:"Nhân viên mẫu"})),
  };
}
export function availablePeople(state: ReviewState): PersonCandidate[] {
  scope(state.centerId);
  return state.candidates.filter(p => eligible(p) && !state.accounts.some(a => a.personId === p.personId));
}
export function createReviewAccount(state: ReviewState, centerId: string, request: CreateRequest): ReviewState {
  scope(centerId);
  if (state.centerId !== centerId) throw Error("Wrong Center");
  if (!request || Object.keys(request).length !== 2 || !Object.hasOwn(request,"personId") || !Object.hasOwn(request,"expectedPersonVersion")) throw Error("Invalid Create Account payload");
  const person = state.candidates.find(p => p.personId === request.personId);
  if (!person || !eligible(person) || person.personVersion !== request.expectedPersonVersion) throw Error("Person is unavailable or changed");
  // Exact same existing Person is idempotent within the review; no second account.
  if (state.accounts.some(a => a.personId === person.personId)) return state;
  return {...state,accounts:[...state.accounts,{...person,status:"ACTIVE",loginReadiness:readiness(false,false),createdAt:"2026-12-15T00:00:00.000Z",createdBy:"Nhân viên mẫu"}]};
}
export function loginReadinessLabel(a: PersonAccount): string {
  if (a.status !== "ACTIVE") return "Không khả dụng";
  if (a.loginReadiness.ready) return "Sẵn sàng";
  if (!a.loginReadiness.mobileVerified) return a.mobileDisplay || a.mobileLastFour ? "Chưa xác minh điện thoại" : "Thiếu điện thoại";
  return "Chưa có credential";
}
export function pickerLabel(p: PersonCandidate): string {
  return [p.fullName,p.age===null?"—":p.age+"t",p.mobileDisplay??"—"].join(" - ");
}
