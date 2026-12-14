// src/cms/case-escalation/index.ts
//
// Public surface of the Case Escalation Management feature.
//
// The RTK Query endpoints and the GraphQL mapping deliberately live outside this
// folder, where every other feature keeps them:
//   src/cms/store/api/caseEscalationApi.ts
//   src/cms/store/api/graphql/caseEscalationQueries.ts   (also read by
//                                                       scripts/validate-gql-map.mjs)
// Everything else - types, pure helpers, the state hook and the components - is
// contained here.

export { default as CaseEscalationManagement } from "@/cms/case-escalation/components/CaseEscalationManagement";
export { useCaseEscalation } from "@/cms/case-escalation/hooks/useCaseEscalation";

export {
  MAX_CASE_ESCALATION_LEVELS,
  CASE_ESCALATION_TYPES,
  CASE_ESCALATION_DEFAULT_TYPE,
  CASE_ESCALATION_INITIAL_TYPE,
  isCaseEscalationType,
  type CaseEscalationType,
  type CaseEscalationLevel,
  type CaseEscalationRuleRecord,
  type CaseEscalationGroup,
  type CaseEscalationScope,
  type CaseEscalationSaveInput,
  type CaseEscalationSaveLevel,
  type CaseEscalationListParams
} from "@/cms/case-escalation/types/caseEscalation.types";

export {
  renumberCaseEscalationLevels,
  createCaseEscalationLevel,
  createInitialCaseEscalationLevels,
  addCaseEscalationLevel,
  removeCaseEscalationLevel,
  updateCaseEscalationLevel,
  canAddCaseEscalationLevel
} from "@/cms/case-escalation/utils/caseEscalationLevel";

export {
  mapCaseEscalationRule,
  mapCaseEscalationResponse,
  groupCaseEscalationRules,
  mapCaseEscalationToDraft,
  mapCaseEscalationDraftToPayload,
  serializeCaseEscalationDraft,
  hasCaseEscalationDraftChanges,
  hasCaseEscalationAssignRule,
  hasActiveCaseEscalationAssignRule
} from "@/cms/case-escalation/utils/caseEscalationMapper";

export {
  validateCaseEscalationConfiguration,
  isValidCaseEscalationSla,
  findInvalidCaseEscalationRecipients,
  collectCaseEscalationIssueCodes,
  type CaseEscalationIssue,
  type CaseEscalationIssueCode,
  type CaseEscalationValidationResult
} from "@/cms/case-escalation/utils/caseEscalationValidator";

export {
  useGetCaseEscalationRulesQuery,
  useGetCaseEscalationRulesByGroupIdQuery,
  useSaveCaseEscalationRuleMutation,
  useDeleteCaseEscalationRuleMutation
} from "@/cms/store/api/caseEscalationApi";
