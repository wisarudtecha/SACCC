// The body a case-update (PATCH /case/:id) is built from.
//
// Every save flow in the app builds that body the same way: take the case's SOP
// read model (GET /dispatch/{caseId}/SOP - see useGetCaseSopQuery), spread it, and
// override the fields the form actually owns. That is deliberate - the update
// REPLACES the record, so a field left out is a field cleared - but it also means
// anything the read model happens to carry travels back to the server, including
// fields the case form never edits.
//
// Two of them are read-only by contract:
//
//   assignmentType / assignmentMode
//     How a case was routed (auto vs manual, and by which rule) is decided per case
//     sub-type by the organization's `assignmentMode[]` settings - see
//     src/cms/utils/orgAssignmentMode.ts - and applied by the dispatch flow. The
//     case record only REPORTS what was applied. Sending the two back would let a
//     stale form value re-route a case nobody asked to re-route, and they are not
//     part of CaseUpdateInput to begin with, so a non-null value fails the whole
//     mutation with BAD_USER_INPUT.
//
// Display them from the SOP payload; never write them back.
//
// The GraphQL side has its own backstop for callers that spread the read model
// without going through here - UPDATE_CASE_MUTATION.omitInputFields in
// src/cms/store/api/graphql/caseQueries.ts, fed from the same list so the two
// cannot drift.

/** Case-record fields the app displays but never sends back on an update. */
export const DISPLAY_ONLY_CASE_FIELDS = ["assignmentType", "assignmentMode"] as const;

/**
 * A copy of a case record without its display-only fields.
 *
 * Returns a new object; the argument is never mutated (`sopData.data` is shared
 * with the query cache, and deleting keys from it in place would blank them out of
 * the screen that is being edited). Null/undefined in, empty object out - the
 * callers spread it over their own fields.
 *
 * The return type is the input's own type on purpose: TypeScript never modelled
 * these keys (they are not on CaseSop), so removing them at runtime is invisible to
 * the type system. That is the point - what is left is exactly the record the
 * save flow has always sent, minus the fields it must not.
 */
export function stripDisplayOnlyCaseFields<T extends object>(record: T | null | undefined): T {
  const body: Record<string, unknown> = { ...record };
  for (const field of DISPLAY_ONLY_CASE_FIELDS) {
    delete body[field];
  }
  return body as unknown as T;
}
