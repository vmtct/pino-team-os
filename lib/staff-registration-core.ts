import { isStaffGender, type StaffGender } from "./staff-registration-gender";

export interface StaffRegistrationIntakeState {
  enabled: boolean;
}

export interface StaffRegistrationDocumentInput {
  fileName: string;
  mimeType: "image/jpeg" | "image/png" | "image/webp";
  byteSize: number;
  body: ArrayBuffer;
}

export interface StaffRegistrationSubmissionInput {
  selectedCenterId: string;
  displayLabel: string;
  email: string;
  password: string;
  mobile: string | null;
  dateOfBirth: string | null;
  gender?: StaffGender;
  currentAddress: string | null;
  governmentIdNumber: string | null;
  bankName: string | null;
  bankAccountNumber: string | null;
  bankAccountHolder: string | null;
  bankBranch: string | null;
  governmentIdFront: StaffRegistrationDocumentInput | null;
  governmentIdBack: StaffRegistrationDocumentInput | null;
  consentAccepted: true;
}

/** PAP-2488: optional canonical enum; missing/blank is null, duplicate or file is invalid. */
export function parseStaffRegistrationGender(form: FormData): {valid:true;value:StaffGender}|{valid:false} {
  const values=form.getAll("gender");
  if(values.length===0)return {valid:true,value:null};
  if(values.length!==1)return {valid:false};
  const value=values[0]===""?null:values[0];
  return isStaffGender(value)?{valid:true,value}:{valid:false};
}

export function hasAffirmativeStaffRegistrationConsent(form: FormData): boolean {
  const values = form.getAll("confirmAccuracy");
  return values.length === 1 && values[0] === "yes";
}

export interface StaffRegistrationCoreBinding {
  status(): Promise<StaffRegistrationIntakeState>;
  listCenters(): Promise<Array<{id:string;displayName:string}>>;
  submit(input: StaffRegistrationSubmissionInput): Promise<{ status: "PENDING" }>;
}

export interface StaffRegistrationEnv {
  PINO_STAFF_REGISTRATION_CORE: StaffRegistrationCoreBinding;
}
