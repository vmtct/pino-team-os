export interface BoCenter {
  id: string;
  key: string;
  displayName: string;
  timeZone: string;
  status: string;
}

export type BoCalendarExclusionScope =
  | { type: "HOUSE"; pathProgramId: null; runningClassId: null }
  | { type: "PATH"; pathProgramId: string; runningClassId: null }
  | { type: "RUNNING_CLASS"; pathProgramId: null; runningClassId: string };
export type BoCalendarExclusionReason = "PUBLIC_HOLIDAY" | "HOUSE_CLOSURE" | "MAINTENANCE" | "STAFF_EVENT" | "ACADEMIC_BREAK" | "OTHER";
export interface BoCalendarExclusion {
  id: string;
  centerId: string;
  scope: BoCalendarExclusionScope;
  startsOnLocalDate: string;
  endsBeforeLocalDate: string;
  reason: BoCalendarExclusionReason;
  reasonDetail: string | null;
  status: "ACTIVE" | "ARCHIVED";
  version: number;
  createdByUserId: string;
  createdAt: string;
  archivedByUserId: string | null;
  archivedAt: string | null;
  archiveReason: string | null;
}
export interface BoCalendarExclusionImpact {
  affectedRunningClasses: number;
  futureScheduledSessions: number;
  sessionsWithParticipation: number;
  consumedOpenStudioSessions: number;
  registrationsToCancel: number;
  bookingsToCancel: number;
  openStudioClaimsToRelease: number;
  openStudioListingsToCancel: number;
  sessionsToCancel: number;
}
export interface BoCalendarExclusionPublishResult { exclusion: BoCalendarExclusion; impact: BoCalendarExclusionImpact }

export interface BoPathProgram {
  id: string;
  code: string;
  displayName: string;
  status: string;
}

export interface BoRunningClass {
  id: string;
  centerId?: string;
  name: string;
  pathProgramId: string;
  timezone: string;
  recurrenceWeekdays: number[];
  startLocalTime: string;
  endLocalTime: string;
  defaultCapacity: number;
  deliveryTopology: "FIXED_COHORT" | "FLEXIBLE_STUDIO" | "OVERLAPPING_COHORT";
  defaultParticipationMinutes: number | null;
  status: string;
}

export interface BoSyllabus {
  id: string;
  pathProgramId: string;
  curriculumWeek: number;
  title: string;
  shortDescription: string | null;
  skillSummary: string | null;
  ageMin: number | null;
  ageMax: number | null;
  thumbnailUrl: string | null;
  coverUrl: string | null;
  publicationStatus: string;
}

export type BoLearningSyllabusOwnerType = "HOUSE_PATH" | "HOUSE_CURRICULUM" | "TOPPI_PROGRAM";
export interface BoLearningSyllabusOwner { type: BoLearningSyllabusOwnerType; id: string }
export interface BoLearningSyllabus { id:string; owner:BoLearningSyllabusOwner; code:string; lifecycle:"ACTIVE"|"ARCHIVED"; revision:number; createdByUserId:string; createdAt:string; archivedByUserId:string|null; archivedAt:string|null; archiveReason:string|null }
export interface BoLearningSyllabusVersion { id:string; syllabusId:string; versionNumber:number; state:"DRAFT"|"PUBLISHED"; title:string; shortDescription:string|null; publicDescription:string|null; tags:string[]; thumbnailMediaId:string|null; coverMediaId:string|null; sourceType:string|null; sourceRef:string|null; provenance:Record<string,unknown>|null; revision:number; createdByUserId:string; createdAt:string; updatedAt:string; publishedByUserId:string|null; publishedAt:string|null }
export interface BoLearningSyllabusSummary { syllabus:BoLearningSyllabus; currentDraftVersionNumber:number|null; latestPublishedVersionNumber:number|null; latestPublishedTitle:string|null }
export interface BoLearningSyllabusDetail { syllabus:BoLearningSyllabus; versions:BoLearningSyllabusVersion[]; currentDraft:BoLearningSyllabusVersion|null; latestPublished:BoLearningSyllabusVersion|null }
export interface BoLearningSyllabusOwnerCatalog { housePaths:Array<{id:string;code:string;displayName:string;status:string}>; houseCurricula:Array<{id:string;code:string;lifecycle:string}>; toppiPrograms:Array<{id:string;code:string}> }
export interface BoLearningSyllabusDraftInput { title:string; shortDescription?:string|null; publicDescription?:string|null; tags?:string[]; thumbnailMediaId?:string|null; coverMediaId?:string|null; sourceType?:string|null; sourceRef?:string|null; provenance?:Record<string,unknown>|null }

export type BoLearningSyllabusProfileKind = "ARTCHITECT" | "PIANOHOUSE" | "LITTLE_PINER";
export interface BoSyllabusRichContent { type:"doc"; content:Array<Record<string,unknown>> }
export interface BoArtSyllabusProfile { syllabusVersionId:string; richContent:BoSyllabusRichContent; toolTags:string[]; worksheetMediaIds:string[]; revision:number; updatedAt:string }
export interface BoPianoSyllabusProfile { syllabusVersionId:string; practiceResourceId:string; practiceResourceVersionId:string; practicePageId:string; revision:number; updatedAt:string }
export interface BoLittlePinerSyllabusProfile extends BoArtSyllabusProfile { practiceResourceId:string; practiceResourceVersionId:string; practicePageId:string }
export interface BoSyllabusWorksheetMedia { mediaAssetId:string; mimeType:"application/pdf"|"image/png"|"image/jpeg"|"image/webp"; byteSize:number|null; createdAt:string; fileName?:string|null; pathProgramId?:string|null }

export interface BoSession {
  id: string;
  runningClassId: string | null;
  pathProgramId: string | null;
  syllabusId: string | null;
  localDate: string | null;
  startsAt: string;
  endsAt: string;
  bookingOpensAt: string;
  bookingClosesAt: string;
  availability: { capacity: number; remainingSeats: number; isFull: boolean };
  registrationCount: number;
  accessOffers: Array<{ offerType: string }>;
  status: string;
}

export type BoSessionSyllabusBindingState = "UNBOUND" | "READY" | "FROZEN";
export type BoSessionSyllabusOwner =
  | { type: "HOUSE_PATH"; id: string }
  | { type: "HOUSE_CURRICULUM"; id: string };
export interface BoSessionSyllabusVersionSummary {
  learningSyllabusVersionId: string;
  learningSyllabusId: string;
  versionNumber: number;
  title: string;
  publishedAt: string | null;
  owner: BoSessionSyllabusOwner;
}
export interface BoSessionSyllabusBindingProjection {
  sessionId: string;
  pathProgramId: string;
  sessionVersion: number;
  sessionStatus: string;
  bindingState: BoSessionSyllabusBindingState;
  hasParticipation: boolean;
  learningSyllabusVersionId: string | null;
  current: BoSessionSyllabusVersionSummary | null;
  candidates: BoSessionSyllabusVersionSummary[];
}
export interface BoSessionSyllabusBindingCommand {
  learningSyllabusVersionId: string;
  expectedSessionVersion: number;
  correctionReason?: string;
}
export interface BoSessionSyllabusBindingResult {
  sessionId: string;
  previousLearningSyllabusVersionId: string | null;
  learningSyllabusVersionId: string;
  sessionVersion: number;
  owner: BoSessionSyllabusOwner;
  correctionReason: string | null;
}

export interface BoSessionLearningOwner {
  sessionId: string;
  staffMemberId: string;
  assignedAt: string;
  assignedByUserId: string | null;
  assignmentSource: "OPERATOR" | "MIGRATION";
  changeReason: string | null;
  updatedAt: string;
  version: number;
}

export interface BoSessionLearningOwnerProjection {
  sessionId: string;
  owner: BoSessionLearningOwner | null;
}

export interface BoSessionLearningOwnerCommand {
  staffMemberId: string;
  expectedVersion?: number;
  reason?: string;
}

export interface BoRegistration {
  id: string;
  sessionId: string;
  displayName: string;
  birthYear: number;
  birthMonth: number;
  birthDay: number | null;
  birthPrecision: "YEAR_MONTH" | "FULL_DATE";
  guardianDisplayName: string | null;
  contactType: "PHONE" | "EMAIL";
  normalizedContactValue: string;
  sourceType: string;
  status: string;
  resolvedStudentProfileId: string | null;
  createdAt: string;
}

export interface BoAccessRole {
  id: string;
  roleKey: string;
  displayName: string;
  roleType: "system" | "custom";
  status: "active" | "archived";
  description: string | null;
  permissionCount: number;
  assignmentCount: number;
}

export interface BoAccessAssignment {
  assignmentId: string;
  roleId: string;
  roleKey: string;
  roleName: string;
  scopeType: "GLOBAL" | "CENTER" | "PATH" | "RUNNING_CLASS";
  scopeId: string | null;
  effectiveFrom: string;
  effectiveUntil: string | null;
}

export interface BoAccessUser {
  id: string;
  staffMemberId: string | null;
  status: string;
  email: string | null;
  assignments: BoAccessAssignment[];
}

export interface BoStaffRecord {
  id: string;
  displayLabel: string;
  status: "active" | "inactive";
  department: string | null;
  roleLabel: string | null;
}

export interface BoStaffProfile extends BoStaffRecord {
  email: string | null;
  mobile: string | null;
  employmentType: string | null;
  startDate: string | null;
}

export interface BoStaffPrivateData {
  staffMemberId: string;
  governmentId: { number: string | null; issueDate: string | null; issuePlace: string | null } | null;
  bank: { name: string; accountNumber: string; accountHolder: string; branch: string | null } | null;
  documents: Array<{ id: string; side: "front" | "back" | "unspecified"; mimeType: string; byteSize: number; createdAt: string }>;
  source: "APPROVED_REGISTRATION" | "STAFF_RECORD";
}

export interface BoStaffPinoriaProjection {
  staffMemberId: string;
  personId: string | null;
  pinoriaSelfId: string | null;
  selfStatus: "ACTIVE" | "ARCHIVED" | null;
  character: {
    id: string;
    config: Record<string, string>;
    loadout: { version: number; slots: Record<string, string> } | null;
  } | null;
  presence: {
    state: "OFF_HOUSE" | "PRESENT";
    centerId: string | null;
    timekeepingSessionId: string | null;
    checkedInAt: string | null;
  };
}

export type BoStaffProfilePatch = Partial<Pick<BoStaffProfile, "displayLabel" | "email" | "mobile" | "employmentType" | "department" | "roleLabel" | "startDate">>;

export type BoStaffOnboardingCommand =
  | { commandType: "ONBOARD_STAFF_RECORD_ONLY"; staff: { displayLabel: string; email?: string; mobile?: string; department?: string; roleLabel?: string; employmentType?: string; startDate?: string } }
  | { commandType: "ONBOARD_STAFF_WITH_ACCESS"; staff: { displayLabel: string; email?: string; mobile?: string; department?: string; roleLabel?: string; employmentType?: string; startDate?: string }; email: string; assignments: BoStaffAccessAssignmentInput[] }
  | { commandType: "PROVISION_ACCESS_FOR_STAFF"; staffMemberId: string; email: string; assignments: BoStaffAccessAssignmentInput[] };

export interface BoStaffAccessAssignmentInput {
  roleId: string;
  scopeType: "GLOBAL" | "CENTER" | "PATH" | "RUNNING_CLASS";
  scopeId: string | null;
}

export interface BoStaffOnboardingResult {
  commandType: BoStaffOnboardingCommand["commandType"];
  staffMemberId: string;
  userId?: string;
  externalIdentityId?: string;
  assignmentIds: string[];
  accessState: "NOT_PROVISIONED" | "PROVISIONED_AWAITING_LOGIN";
}

export interface BoStaffRegistrationRequest {
  id: string;
  status: "PENDING";
  displayLabel: string;
  email: string;
  mobile: string | null;
  governmentIdLast4: string;
  bankAccountLast4: string;
  documents: { front: boolean; back: boolean };
  submittedAt: string;
  version: number;
}

export type BoStaffRegistrationPinoriaIdentity =
  | { mode: "CREATE_STAFF_ONLY_PERSON" }
  | { mode: "LINK_EXISTING_STUDENT"; studentProfileId: string };

export interface BoStaffRegistrationApprovalResult {
  registrationRequestId: string;
  status: "APPROVED";
  staffMemberId: string;
  userId: string;
  assignmentIds: string[];
  accessState: "PROVISIONED_PASSWORD_READY" | "LINKED_EXISTING_ACCESS";
  authenticationMethod: "LOCAL_PASSWORD" | "EXISTING_ACCESS";
}

export interface BoStaffPasswordResetResult {
  userId: string;
  staffMemberId: string;
  state: "PASSWORD_RESET_REQUIRED";
  credentialVersion: number;
  temporaryPassword?: string;
}

export interface BoContext {
  userId: string;
  email: string;
  staffMemberId: string | null;
  displayName: string | null;
  staffProfile: {
    displayName: string;
    status: string;
    department: string | null;
    roleLabel: string | null;
    employmentType: string | null;
  } | null;
  surface: "BO";
  entitled: true;
  permissionKeys: string[];
}

export interface BoLearnerDirectoryItem {
  id: string;
  displayName: string;
  birthYear: number | null;
  birthPrecision: string;
  status: string;
  houseMember: boolean;
  activeSubscriptions: number;
  activePaths: Array<{ id: string; displayName: string }>;
}

export interface BoLearnerSubscription {
  id: string;
  studentProfileId: string;
  pathProgramId: string;
  pathDisplayName: string;
  lifecycle: string;
  serviceStartsOn: string | null;
  contractualStartsOn: string | null;
  contractualEndsOn: string | null;
  productPlanId: string | null;
  termWeeks: 12 | 24 | 48 | null;
  weeklyCommitment: number;
  predecessorSubscriptionId: string | null;
  transitionType: string | null;
  commercialReference: string | null;
  completedAt: string | null;
  version: number;
  /** Legacy wire values only; null once contractual retirement is active. Not an entitlement. */
  historicalBalance: number | null;
  effectiveAvailableUnits: number | null;
}
/** Compatibility wire union during coordinated Core/Team rollout. Legacy projection
 * is read-only historical compatibility, never a contractual end-date authority. */
export type BoSubscriptionContractualCompletion =
  | { status: "CONTRACTUAL"; subscriptionId: string; contractualEndsOn: string; calculatedAt: string; provenance: "SUBSCRIPTION_CONTRACTUAL_END" }
  | { status: "ACTUAL"; subscriptionId: string; completedAt: string }
  | { status: "UNAVAILABLE"; subscriptionId: string; reason: "SUBSCRIPTION_NOT_ACTIVE" | "CONTRACTUAL_END_UNKNOWN"; calculatedAt: string };
export type BoSubscriptionProjectedCompletion = BoSubscriptionContractualCompletion
  | { status: "PROJECTED"; subscriptionId: string; remainingUnits: number; projectedCompletionLocalDate: string; calculatedAt: string }
  | { status: "UNAVAILABLE"; subscriptionId: string; reason: string; remainingUnits: number; placementState: string | null; calculatedAt: string };

export type BoProductPlanBadge = "ENTRY" | "HERO" | "STANDARD";
export type BoPaymentTransactionKind = "PAYMENT" | "REFUND";
export type BoPaymentMethod = "CASH" | "BANK_TRANSFER" | "CARD" | "OTHER";
export interface BoProductPlan { id: string; cadence: number; termWeeks: 12 | 24 | 48; purchasedUnits: number; listPriceMinor: number; currency: string; enabled: boolean; badge: BoProductPlanBadge; createdAt: string; updatedAt: string; version: number }
export interface BoBill { id: string; payerParentUserId: string; currency: string; billDiscountMinor: number; dueOn: string | null; campaignReference: string | null; voidedAt: string | null; createdAt: string; updatedAt: string; version: number }
export interface BoBillItem { id: string; billId: string; productPlanId: string; studentProfileId: string; subscriptionId: string; quantity: number; unitPriceMinor: number; discountAmountMinor: number; descriptionSnapshot: string; createdAt: string }
export interface BoSpecialtyBillItem { id: string; billId: string; specialtyPurchaseId: string; specialtyOfferId: string; studentProfileId: string; quantity: number; unitPriceMinor: number; discountAmountMinor: number; descriptionSnapshot: string; createdAt: string }
export interface BoPaymentTransaction { id: string; billId: string; transactionKind: BoPaymentTransactionKind; amountMinor: number; occurredAt: string; method: BoPaymentMethod; reference: string | null; note: string | null; status: "CONFIRMED" | "VOID"; createdAt: string; updatedAt: string; version: number }
export interface BoBillSummary { bill: BoBill; items: BoBillItem[]; specialtyItems: BoSpecialtyBillItem[]; transactions: BoPaymentTransaction[]; grossAmountMinor: number; itemDiscountMinor: number; netAmountMinor: number; collectedAmountMinor: number; balanceMinor: number; paymentState: "OPEN" | "PARTIALLY_PAID" | "PAID" | "VOID"; isOverdue: boolean }
export interface BoSaleContractSnapshot { cadence: number; termWeeks: 12 | 24 | 48; plannedSessions: number; contractualStartsOn: string; contractualEndsOn: string | null }
/** saleContract is optional only for the pre-cutover supplier and legacy registration
 * recovery, which has no authoritative original Sale receipt. Never derive it from a
 * mutable Product Plan. purchasedUnits is historical provenance, not an entitlement. */
export interface BoSaleResult { productPlan: BoProductPlan; bill: BoBillSummary; billItem: BoBillItem; subscriptionId: string; contractualStartsOn: string; contractualEndsOn: string | null; purchasedUnits: number | null; saleContract?: BoSaleContractSnapshot }

export interface BoSpecialtyFamily { id:string; pathProgramId:string; code:string; displayName:string; sortOrder:number; status:string; version:number; createdAt:string; updatedAt:string }
export interface BoSpecialtyModule { id:string; familyId:string; pathProgramId:string; code:string; displayName:string; level:number; sortOrder:number; status:string; version:number; createdAt:string; updatedAt:string }
export interface BoSpecialtyOffer { id:string; specialtyModuleId:string; offerCode:string; offerMode:string; listPriceMinor:number; currency:string; nominalUnits:number; enabled:boolean; metadata:Record<string,unknown>; createdAt:string; updatedAt:string; version:number }
export interface BoPinoriaRelic { id:string; relicKey:string; displayName:string; metadata:Record<string,unknown>; status:string; createdAt:string; updatedAt:string; version:number }
export interface BoSpecialtyRewardDefinition { id:string; specialtyModuleId:string; rewardCode:string; rewardKind:"PHYSICAL"|"PINORIA_RELIC"; displayName:string; pinoriaRelicId:string|null; metadata:Record<string,unknown>; status:string; createdAt:string; updatedAt:string; version:number }
export interface BoSpecialtyCatalog { families:BoSpecialtyFamily[]; modules:BoSpecialtyModule[]; offers:BoSpecialtyOffer[]; rewards:BoSpecialtyRewardDefinition[]; relics:BoPinoriaRelic[] }
export interface BoSpecialtyPurchaseDecision { allowed:boolean; reasons:string[]; offer:BoSpecialtyOffer; studentProfileId:string; sourceSubscription:{id:string;lifecycle:string;studentProfileId:string;pathProgramId:string}|null; sourceAvailableUnits:number|null; policySource:"BUILTIN_PERMISSIVE_V1"|"POLICY_CENTER"; policyVersionId:string|null; policy:Record<string,unknown> }
export interface BoSpecialtyPurchase { id:string; studentProfileId:string; specialtyModuleId:string; specialtyOfferId:string; offerMode:string; priceMinor:number; currency:string; nominalUnits:number; sourceSubscriptionId:string|null; billId:string; policySource:"BUILTIN_PERMISSIVE_V1"|"POLICY_CENTER"; policyVersionId:string|null; purchasedAt:string }
export interface BoSpecialtyAllocation { id:string; purchaseId:string; studentProfileId:string; specialtyModuleId:string; sourceSubscriptionId:string|null; allocatedUnits:number; createdAt:string }
export interface BoSpecialtyPurchaseResult { purchase:BoSpecialtyPurchase; allocation:BoSpecialtyAllocation; bill:BoBillSummary }
export interface BoSpecialtyClaim { id:string; allocationId:string; sessionId:string; quantity:number; sourceServiceUnitMovementId:string|null; claimedAt:string }
export interface BoSpecialtyCompletion { id:string; allocationId:string; completedByUserId:string; policySource:"BUILTIN_PERMISSIVE_V1"|"POLICY_CENTER"; policyVersionId:string|null; evidence:Record<string,unknown>; completedAt:string }
export interface BoSpecialtyPhysicalRewardGrant { id:string; completionId:string; rewardDefinitionId:string; studentProfileId:string; status:"PENDING"|"FULFILLED"; grantedAt:string; fulfilledByUserId:string|null; fulfilledAt:string|null; version:number }
export interface BoSpecialtyCompletionResult { completion:BoSpecialtyCompletion; allocation:BoSpecialtyAllocation; physicalRewards:BoSpecialtyPhysicalRewardGrant[]; pinoriaRelics:Array<Record<string,unknown>> }
export interface BoSpecialtyStudentSummary { studentProfileId:string; allocations:Array<{id:string;purchaseId:string;studentProfileId:string;specialtyModuleId:string;sourceSubscriptionId:string|null;allocatedUnits:number;createdAt:string;offerMode:string;priceMinor:number;currency:string;billId:string;purchasedAt:string;offerCode:string;specialtyName:string;level:number;claimedUnits:number;remainingUnits:number;completion:BoSpecialtyCompletion|null;physicalRewards:Array<Record<string,unknown>>;pinoriaRelics:Array<Record<string,unknown>>}> }

export interface BoLearnerEnrollment {
  id: string;
  subscriptionId: string;
  runningClassId: string;
  runningClassName: string;
  effectiveFromLocalDate: string;
  effectiveUntilExclusiveLocalDate: string | null;
  plannedEntryLocalTime: string | null;
  plannedDurationMinutes: number | null;
  predecessorEnrollmentId: string | null;
  transitionType: string | null;
  version: number;
}

export interface BoLearnerLifecycle {
  student: BoLearnerDirectoryItem & { birthMonth: number | null; birthDay: number | null; version: number };
  houseMembership: { id: string; joinedAt: string } | null;
  guardians: Array<{ relationshipId: string; relationshipType: string; parent: { id: string; displayName: string | null; status: string; contacts: Array<{ id: string; type: string; value: string; primary: boolean; verifiedAt: string | null }> } }>;
  subscriptions: Array<{ subscription: BoLearnerSubscription; enrollments: BoLearnerEnrollment[] }>;
}

export interface BoParentSearchResult {
  parent: { id: string; displayName: string | null; status: string; createdAt: string; updatedAt: string; version: number };
  contacts: Array<{ id: string; parentUserId: string; identifierType: "PHONE" | "EMAIL"; normalizedValue: string; isPrimary: boolean; verifiedAt: string | null; createdAt: string; retiredAt: string | null }>;
}

export interface BoStudentIntakeVoidResult {
  studentProfileId: string;
  studentStatus: "ARCHIVED";
  guardianRelationshipId: string;
  guardianStatus: "ENDED";
  parentUserId: string;
  parentDisposition: "REUSED_UNCHANGED" | "PRESERVED_SHARED" | "ARCHIVED";
  retiredContactCount: number;
}

export interface BoPinoriaOnboardingGrant {
  id: string;
  pinoriaSelfId: string;
  attempt: number;
  status: "AVAILABLE" | "CONSUMED" | "REVOKED";
  reason: "INITIAL" | "MANUAL_RERUN";
  grantedAt: string;
  consumedAt: string | null;
  revokedAt: string | null;
}
export interface BoPinoriaOnboardingStatus {
  pinoriaSelfId: string;
  characterId: string | null;
  available: BoPinoriaOnboardingGrant | null;
  history: BoPinoriaOnboardingGrant[];
}
export interface BoPinoriaOnboardingStarterSet {
  id: string;
  displayName: string;
  version: number;
  webmAssetKey: string | null;
  members: Array<{variantId:string;displayName:string;slot:string|null;assetKey:string;renderMode:string;renderMetadata:Record<string,unknown>;sortOrder:number}>;
  slots: Record<string,string|null>;
}
export type BoCompanionFeedUnavailableReason = "NO_OPEN_VISIT" | "MULTIPLE_OPEN_VISITS" | "NO_FRUIT" | "RITUAL_READY" | "FEED_LIMIT_REACHED" | "LEVEL_UNDEFINED" | "NOT_AUTHORIZED" | null;
export interface BoStudentPinoriaSummary {
  fruitBalance: number;
  waterSigil: { credentialId: string; awardedAt: string } | null;
  operationContext: { visitState: "NONE" | "OPEN" | "AMBIGUOUS"; openVisit: { visitId: string; centerId: string; checkedInAt: string } | null; feedAuthorized: boolean };
  companions: Array<{
    companionId: string; acquiredAt: string; status: string;
    species: { id: string; key: string; displayName: string; companionAssetKey: string; sigilAssetKey: string | null };
    materializationLevel: number; state: string; stageFeedCount: number; readinessRuleKey: string | null; version: number;
    actions: { feed: { available: boolean; reason: BoCompanionFeedUnavailableReason } };
  }>;
}

export interface BoOpenStudioListing {
  id: string;
  sessionId: string;
  syllabusId: string;
  experienceType: "KHAM_PHA" | "CAO_CAP" | "CHUYEN_DE";
  status: "DRAFT" | "PUBLISHED" | "CLOSED" | "CANCELLED";
  version: number;
  bookingOpensAt: string | null;
  bookingClosesAt: string | null;
  centerId: string;
  localDate: string;
  scheduledStartsLocal: string;
  scheduledEndsLocal: string;
  pathProgramId: string;
  pathDisplayName: string;
  syllabusTitle: string;
  claimCount: number;
}
export interface BoOpenStudioClaim {
  id: string;
  passId: string;
  listingId: string;
  participantMode: "OWNER" | "SIBLING" | "GUEST";
  status: "RESERVED" | "CONSUMED" | "RELEASED";
  bookingId: string | null;
  registrationId: string | null;
  studentProfileId: string | null;
  studentDisplayName: string | null;
  passClass: "MONTHLY_PATH" | "BRING_A_FRIEND";
  sessionId: string;
  centerId: string;
  localDate: string;
  scheduledStartsLocal: string;
  scheduledEndsLocal: string;
  experienceType: string;
  reservationStatus: string | null;
  participantOutcome: string | null;
  settlementState: string;
}
export interface BoOpenStudioOperations {
  listings: BoOpenStudioListing[];
  claims: BoOpenStudioClaim[];
}
export interface BoOpenStudioListingCatalog {
  sessions: Array<{ id: string; centerId: string; pathProgramId: string; localDate: string; scheduledStartsAt: string; scheduledEndsAt: string; status: string; version: number }>;
  syllabi: Array<{ id: string; pathProgramId: string; title: string; publicationStatus: string; specialtyModuleId: string | null; specialtyConflict: boolean }>;
}

export interface BoOpenStudioPass {
  pass: {
    id: string;
    passClass: "MONTHLY_PATH" | "BRING_A_FRIEND";
    houseMembershipId: string;
    ownerStudentProfileId: string | null;
    pathProgramId: string | null;
    issuanceCenterId: string;
    issuancePeriodKey: string;
    validFrom: string;
    validUntilExclusive: string;
    revokedAt: string | null;
  };
  effectiveNow: boolean;
}

export interface BoWorkforceShiftTemplate {
  id: string;
  centerId: string;
  code: string;
  displayLabel: string;
  startLocalTime: string;
  endLocalTime: string;
  status: "ACTIVE" | "INACTIVE";
  createdAt: string;
  updatedAt: string;
}

export interface BoWorkforcePlanningBootstrap {
  centers: Array<{ id: string; key: string; displayName: string; timeZone: string; status: string; canManageShiftTemplates: boolean; canEditPlanning: boolean; canLockAvailability:boolean; canReopenAvailability:boolean; canPublishPlanning:boolean; canReopenPlanning:boolean; canManageCenterPolicy:boolean }>;
  terms: Array<{ id: string; centerId: string; code: string; displayName: string; startDate: string; endDate: string; createdAt: string; updatedAt: string }>;
  termWeeks: Array<{ id: string; termId: string; code: string; ordinal: number; startDate: string; endDate: string; rhythmKey: string; createdAt: string; updatedAt: string }>;
  canManageGlobalPolicy: boolean;
}

export interface BoWorkforceWindowDecision {
  kind: "AVAILABILITY" | "PLANNING";
  state: "OPEN" | "LOCKED";
  reason: "POLICY" | "MANUAL_LOCK" | "MANUAL_REOPEN" | "REGISTRATION_CLOSED" | "CONFIGURATION_UNAVAILABLE";
  cutoffAt: string | null;
  overrideUntil: string | null;
  policyVersionId: string | null;
  controlVersion: number;
  availabilityRegistrationOpen: boolean;
  shiftPlanExists?: boolean;
}

export interface BoWorkforceAvailability {
  id: string;
  staffMemberId: string;
  centerId: string;
  termWeekId: string;
  status: "DRAFT" | "SUBMITTED" | "VOIDED";
  version: number;
  submittedAt: string | null;
  voidedAt: string | null;
  voidedByUserId: string | null;
  voidReason: string | null;
  createdAt: string;
  updatedAt: string;
  items: Array<{ workDate: string; shiftTemplateId: string }>;
}

export interface BoWorkforceAssignment {
  id: string;
  staffMemberId: string;
  centerId: string;
  workDate: string;
  shiftTemplateId: string;
  timeBasis: "SHIFT_TEMPLATE" | "TEACHING_SESSIONS";
  coverageMode: "FULL_SHIFT" | "CLASSROOM_TIME" | "CUSTOM_RANGE";
  effectiveStartLocal: string | null;
  effectiveEndLocal: string | null;
  coverageSource: Record<string, unknown> | null;
  coverageDecidedByUserId: string | null;
  coverageDecidedAt: string | null;
  effectiveWork?: {
    assignmentId: string;
    timeBasis: "SHIFT_TEMPLATE" | "TEACHING_SESSIONS";
    coverageMode: "FULL_SHIFT" | "CLASSROOM_TIME" | "CUSTOM_RANGE";
    windows: Array<{ startsLocal: string; endsLocal: string; sourceType: "SHIFT_TEMPLATE" | "SESSION" | "CUSTOM_RANGE"; sourceIds: string[] }>;
    reconciliationRequired: boolean;
  };
  termWeekId: string | null;
  status: "ACTIVE" | "CANCELLED";
  assignedByUserId: string;
  assignedAt: string;
  cancelledByUserId: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  replacesAssignmentId: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BoUnscheduledCheckInRequest {
  id: string; staffMemberId: string; centerId: string; workDate: string; reason: string;
  status: "REQUESTED" | "APPROVED" | "DECLINED" | "CANCELLED";
  requestedAt: string; requestedByUserId: string; approvedAt: string | null; approvedByUserId: string | null;
  declinedAt: string | null; declinedByUserId: string | null; declineReason: string | null; generatedAssignmentId: string | null;
  version: number; createdAt: string; updatedAt: string; staffDisplayLabel: string; centerDisplayName: string;
}

export interface BoWorkforceShiftRoleAssignment {
  id: string;
  shiftAssignmentId: string;
  roleType: "FRONT_DESK" | "SHIFT_LEADER" | "TEACHER";
  targetType: "CENTER" | "SESSION";
  targetId: string;
  status: "ACTIVE" | "CANCELLED";
  version: number;
  assignedByUserId: string;
  assignedAt: string;
  cancelledByUserId: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BoWorkforceTeachingSession {
  id: string;
  centerId: string;
  runningClassId: string | null;
  runningClassDisplayName: string | null;
  localDate: string;
  scheduledStartsLocal: string;
  scheduledEndsLocal: string;
  status: string;
  canAssignLearningOwner: boolean;
  learningOwner: null | {
    sessionId: string;
    staffMemberId: string;
    assignedAt: string;
    assignedByUserId: string | null;
    assignmentSource: "OPERATOR" | "MIGRATION";
    changeReason: string | null;
    updatedAt: string;
    version: number;
  };
}

export interface BoWorkforceRunningClassResponsibility {
  id: string;
  shiftAssignmentId: string;
  roleType: "TEACHER" | "TEACHING_ASSISTANT";
  runningClassId: string;
  status: "ACTIVE" | "CANCELLED";
  version: number;
  assignedByUserId: string;
  assignedAt: string;
  cancelledByUserId: string | null;
  cancelledAt: string | null;
  cancellationReason: string | null;
  createdAt: string;
  updatedAt: string;
}

export interface BoOperationalShiftPlanResult {
  assignment: BoWorkforceAssignment;
  roleAssignments: BoWorkforceShiftRoleAssignment[];
  runningClassResponsibilities?: BoWorkforceRunningClassResponsibility[];
  learningOwners: BoWorkforceTeachingSession["learningOwner"][];
}

export interface BoWorkforceWeeklyPlanning {
  centerId: string;
  termWeekId: string;
  startDate: string;
  endDate: string;
  staff: Array<{ id: string; displayLabel: string }>;
  templates: BoWorkforceShiftTemplate[];
  availability: BoWorkforceAvailability[];
  availabilityHistory: BoWorkforceAvailability[];
  assignments: BoWorkforceAssignment[];
  roleAssignments: BoWorkforceShiftRoleAssignment[];
  runningClassResponsibilities?: BoWorkforceRunningClassResponsibility[];
  sessions: BoWorkforceTeachingSession[];
  windows?: { availability: BoWorkforceWindowDecision; planning: BoWorkforceWindowDecision };
}

export interface BoTimekeepingSession {
  id: string;
  staff: { id: string; displayLabel: string };
  centerId: string;
  workDate: string;
  assignmentId: string | null;
  assignment: null | {
    id: string;
    shiftTemplateId: string;
    workDate: string;
    status: "ACTIVE" | "CANCELLED";
    replacesAssignmentId: string | null;
    cancelledAt: string | null;
    shift: null | { displayLabel: string; startLocalTime: string; endLocalTime: string };
  };
  checkInAt: string;
  checkOutAt: string | null;
  status: "OPEN" | "CLOSED";
  durationSeconds: number | null;
  anomalyFlags: Array<"MISSING_ASSIGNMENT" | "ASSIGNMENT_UNAVAILABLE">;
  recorded: { checkInAt: string; checkOutAt: string | null; durationSeconds: number | null };
  effective: { checkInAt: string; checkOutAt: string | null; durationSeconds: number | null };
  latestReviewRequest?: {reason:string;createdAt:string};
  latestCorrection: null | {
    id: string;
    correctionType: "CHECK_IN_AT" | "CHECK_OUT_AT" | "MISSED_CHECKOUT";
    reason: string;
    createdByUserId: string;
    createdAt: string;
    supersedesCorrectionId: string | null;
  };
}

export interface BoTimekeepingMissedCheckoutResult {
  session: { id: string; staffMemberId: string; centerId: string; assignmentId: string | null; workDate: string; status: "CLOSED"; checkInAt: string; checkOutAt: string; createdAt: string; updatedAt: string };
  resolution: { reason: string; resolvedByUserId: string; resolvedAt: string };
}

export interface BoTimekeepingCorrectionResult {
  correction: {
    id: string;
    timekeepingSessionId: string;
    correctionType: "CHECK_IN_AT" | "CHECK_OUT_AT";
    reason: string;
    correctedCheckInAt: string;
    correctedCheckOutAt: string;
    createdByUserId: string;
    supersedesCorrectionId: string | null;
    createdAt: string;
  };
  effective: { checkInAt: string; checkOutAt: string; durationSeconds: number };
}

export interface BoTimekeepingPage {
  data: BoTimekeepingSession[];
  nextCursor: string | null;
  summary: { totalSessions: number; openSessions: number; closedSessions: number };
}

export interface BoSubscriptionDirectoryItem {
  id:string; studentProfileId:string; studentDisplayName:string; pathProgramId:string; pathDisplayName:string; lifecycle:string;
  serviceStartsOn:string|null; contractualEndsOn:string|null; weeklyCommitment:number; termWeeks:number|null;
  commercialReference:string|null; productPlanId:string|null; listPriceMinor:number|null; itemDiscountMinor:number;
  billDiscountMinor:number; finalAmountMinor:number|null; historicalBalance:number|null; effectiveAvailableUnits:number|null;
  createdAt:string; updatedAt:string; version:number;
}
export interface BoSubscriptionDirectoryPage {
  items:BoSubscriptionDirectoryItem[]; limit:number; total:number;
  nextCursor:{createdAt:string;id:string}|null;
}
/** PAP-731: salary only arrives through an explicit authorized private reveal. */
export interface BoStaffCompensationEntry {
  id: string;
  staffMemberId: string;
  effectiveFrom: string;
  periodUntilExclusive: string | null;
  state: "CURRENT" | "HISTORICAL" | "SCHEDULED";
  amountMinor: number;
  currency: "VND";
  note: string | null;
  version: number;
  updatedAt: string;
}
