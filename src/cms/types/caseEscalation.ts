// src/cms/case-escalation/types/caseEscalation.types.ts
/**
 * Case Escalation Management — domain types.
 *
 * CONTRACT SOURCE (verified, not assumed)
 * ---------------------------------------
 * `src/cms/mocks/caseEscalationCURL.sh` documents the four operations and carries
 * captured payloads. The GraphQL schema was then introspected on 2026-12-14 against
 * `https://cc-bff-stg.one-sky.ai/graphql`, which settled three things the document
 * left open:
 *
 *   CaseEscalationRuleQuery.GetListCaseEscalationRule(input: CaseEscalationRuleListInput): ListResult
 *   CaseEscalationRuleQuery.GetCaseEscalationRuleById(input: GetIdInput): ApiResponse
 *   CaseEscalationRuleMutation.SaveCaseEscalationRule(input: SaveCaseEscalationRuleInput!): ApiResponse
 *   CaseEscalationRuleMutation.DeleteCaseEscalationRule(input: GetIdInput!): ApiResponse
 *
 *   1. The LIST returns `ListResult`, NOT `ApiResponse`. `ListResult` carries
 *      `currentPage / pageSize / totalFiltered / totalRecords / totalPage` alongside
 *      `status / msg / data / desc`, so those pagination fields ARE selectable here
 *      (the generic `ApiResponse` does not define them - see the anti-regression
 *      lesson on list mappings requesting fields their return type lacks).
 *   2. `GetCaseEscalationRuleById` takes `GetIdInput { id }` where `id` is the
 *      **group** UUID, and returns an ARRAY of rule records inside `data`.
 *   3. Field requiredness, which the document could not establish:
 *
 *        CaseEscalationRuleLevelInput
 *          level:   Int!            required
 *          type:    String!         required
 *          subject: String!         required
 *          to:      [String!]!      required (the FIELD must be present; [] is valid)
 *          cc:      [String!]       optional
 *          bcc:     [String!]       optional
 *          sla:     Int             optional
 *          msgId:   String          optional
 *          active:  Boolean         optional
 *
 *      So `sla`, `msgId` and `active` are genuinely optional inputs. This module
 *      still always sends `to`/`cc`/`bcc` (an array, possibly empty) because the
 *      first two are non-null and the third pairs with it.
 *
 * `data` is the generic `JSON` scalar, so the RECORD shape is not in the schema; it
 * was measured on staging on 2026-12-14. Rows carry
 * `id groupId orgId typeId sTypeId level type subject to cc bcc sla msgId active
 * createdAt updatedAt createdBy updatedBy`. Note `id` is an INTEGER there while
 * `groupId` is the UUID - they are different identifiers and only `groupId`
 * identifies a Configuration Group.
 *
 * TWO THINGS THE CONTRACT DOCUMENT CANNOT TELL YOU, measured instead:
 *
 *   1. `GetListCaseEscalationRule` returns ONE ROW PER CONFIGURATION (that group's
 *      level-0 row), NOT one row per level. The document's own sample shows it -
 *      `totalRecords: 1` for a group whose by-id response has four rows - and a save
 *      of two levels reads back as `totalRecords: 1`. So a list row may DESCRIBE a
 *      level, but it cannot COUNT the group's levels, and `totalRecords` counts
 *      groups.
 *   2. `CaseEscalationRuleLevelInput.msgId` is nullable in the schema, but the server
 *      REJECTS a save without it: `{ status: "-1", desc: "msgId must be a valid uuid
 *      for every level" }`. The client therefore treats a template as required.
 */

/**
 * How many Escalation Levels the UI allows.
 *
 * A frontend limit only: the backend defines neither a minimum nor a maximum
 * (confirmed - `levels` is an unbounded list in `SaveCaseEscalationRuleInput`).
 * Kept here as the single definition; nothing else may hardcode it.
 */
export const MAX_CASE_ESCALATION_LEVELS = 10;

/** Rule kinds the BFF's payloads actually use. No others are supported. */
export type CaseEscalationType = "assign" | "escalate";

/**
 * The values the Rule Type Select offers.
 *
 * `type` on the wire is a plain `String`, so a stored value outside this list is
 * possible. It is never dropped: the draft keeps whatever the server sent and the
 * validator reports it (see `caseEscalationValidator.ts`).
 */
export const CASE_ESCALATION_TYPES: readonly CaseEscalationType[] = ["assign", "escalate"];

/** Rule type used by a newly added Level, per the confirmed requirements. */
export const CASE_ESCALATION_DEFAULT_TYPE: CaseEscalationType = "escalate";

/** Rule type of the single Level a brand-new Configuration starts with. */
export const CASE_ESCALATION_INITIAL_TYPE: CaseEscalationType = "assign";

/** True when `value` is one of the rule types this application can submit. */
export const isCaseEscalationType = (value: unknown): value is CaseEscalationType =>
  typeof value === "string" && (CASE_ESCALATION_TYPES as readonly string[]).includes(value);

/**
 * One rule record exactly as the BFF returns it.
 *
 * `level` is a number, `id` is the rule's own id (an integer in the captured
 * payloads, but read tolerantly), and `groupId` is the Configuration Group's UUID -
 * the only identifier that may be used for group-level read/delete.
 */
export interface CaseEscalationRuleRecord {
  /** The rule's own id. NOT a group identifier - do not pass this to Delete. */
  id: string;
  /** Configuration Group UUID. The identity of the whole Configuration. */
  groupId: string;
  typeId: string;
  sTypeId: string;
  level: number;
  /** Raw wire value; may be outside `CaseEscalationType` on unexpected data. */
  type: string;
  subject: string;
  to: string[];
  cc: string[];
  bcc: string[];
  /** Minutes. `null` when the server holds no value. */
  sla: number | null;
  /** Email template id. `null` when the server holds no value. */
  msgId: string | null;
  active: boolean;
  /**
   * Audit fields the list row carries. `updatedAt`/`updatedBy` are `null` for a row
   * the server has not stamped (a just-created record has `updatedAt: null` - measured
   * 2026-12-14); the list falls back to `createdAt` for the last-updated column and
   * does not display the updater username.
   */
  createdAt: string | null;
  updatedAt: string | null;
  updatedBy: string | null;
}

/**
 * One editable Level.
 *
 * Deliberately separate from `CaseEscalationRuleRecord`: the draft has no `id` and
 * no `groupId` (the Save input defines neither), and its `level` is assigned by the
 * frontend rather than read from the server.
 */
export interface CaseEscalationLevel {
  /** Frontend-assigned, continuous from 0. Never editable by hand. */
  level: number;
  /** Raw value, so an unsupported stored type is preserved and reported. */
  type: string;
  subject: string;
  to: string[];
  cc: string[];
  bcc: string[];
  /** Minutes; `null` means "not supplied" (the input type allows null). */
  sla: number | null;
  msgId: string | null;
  active: boolean;
}

/** The `typeId` + `sTypeId` pair that scopes a Configuration. */
export interface CaseEscalationScope {
  typeId: string;
  sTypeId: string;
}

/** One Configuration Group: every rule record sharing a `groupId`. */
export interface CaseEscalationGroup {
  groupId: string;
  typeId: string;
  sTypeId: string;
  /** Sorted by `level` ascending. */
  levels: CaseEscalationRuleRecord[];
}

/**
 * One entry of the Save payload.
 *
 * Exactly the nine fields `CaseEscalationRuleLevelInput` defines - nothing else is
 * ever sent. Built by `mapCaseEscalationDraftToPayload`, which PICKS these keys
 * instead of spreading the draft: the GraphQL input type is strict at every level,
 * so an extra key fails the whole mutation with `BAD_USER_INPUT` (there is no REST
 * fallback when `VITE_USE_GRAPHQL` is on).
 */
export interface CaseEscalationSaveLevel {
  level: number;
  type: string;
  subject: string;
  to: string[];
  cc: string[];
  bcc: string[];
  /**
   * Minutes, always a number: a level the admin left blank is sent as 0, because the
   * product reads "not specified" as "no delay". `CaseEscalationRuleLevelInput.sla` is
   * nullable, so sending it on every level is legal.
   */
  sla: number;
  msgId?: string;
  active?: boolean;
}

/** `SaveCaseEscalationRuleInput`. `typeId + sTypeId` identify the group; no groupId is sent. */
export interface CaseEscalationSaveInput {
  typeId: string;
  sTypeId: string;
  levels: CaseEscalationSaveLevel[];
}

/**
 * Query arguments for `GetListCaseEscalationRule`.
 *
 * `typeId` / `sTypeId` are OPTIONAL and this screen omits them: the list shows every
 * configuration in the organisation and filters in the view. Both are nullable in
 * `CaseEscalationRuleListInput`, so an unfiltered read is a supported request.
 */
export interface CaseEscalationListParams {
  typeId?: string;
  sTypeId?: string;
  start: number;
  length: number;
}
