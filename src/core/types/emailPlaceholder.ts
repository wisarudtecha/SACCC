// src/core/types/emailPlaceholder.ts
//
// Placeholder variables that may be inserted into an email field (Subject and,
// since the rich text editor, Body).
//
// CONTRACT SOURCE — what was verified, and what was not
// -----------------------------------------------------
// GraphQL (introspected against `VITE_GRAPHQL_BASE_URL` on 2026-12-08):
//
//   Query.GlobalVariable -> GlobalVariableQuery
//     GetPlaceholders: ApiResponse            (NO arguments)
//     GetListGlobalVariable(input: GlobalVariableListInput): ListResult
//     GetGlobalVariableById(input: GetIdInput): ApiResponse
//
//   ApiResponse { status: String, msg: String, data: JSON, desc: String }
//
// REST: `GET /api/v1/global_variable/placeholders` exists on the BFF (it answers
// 401 Unauthorized anonymously, i.e. the route is registered behind auth). The
// RTK endpoint below is therefore keyed `/global_variable/placeholders`, the path
// the base query is already scoped to.
//
// THE RECORD inside `data` — CAPTURED from a live response on 2026-12-08. It is a
// map of maps, NOT a list of rows:
//
//   data.system.cms.<variableKey> = { label: String, labelTh: String, source: String }
//
// e.g. `data.system.cms.country = { label: "Country", labelTh: "ประเทศ",
// source: "area_countries" }`. Consequences this module lives with:
//
//   - the variable key is the KEY of the object, not a field inside it. It is
//     camelCase and is what `{{key}}` is built from (`country` -> `{{country}}`);
//   - there is NO token field, so `{{key}}` is the only token form the frontend
//     can produce. If the backend later changes the token convention, this type
//     and `buildPlaceholderToken` are the two places to change;
//   - `labelTh` is present for every entry captured so far, but is still read
//     defensively (an entry without it falls back to `label`);
//   - `source` (the table the value comes from: `tix_cases`, `area_countries`,
//     `um_users`, ...) is NOT carried on this type. Nothing renders it, and a
//     table name is not a display label for an admin; it is available in the
//     payload if a future requirement wants to show or group by it;
//   - the group path (`system` -> `cms`) is reported as the row's `category`, so
//     the selector's grouping stays truthful if the backend adds another module
//     (`system.crm`) and today renders one group heading.
//
// `src/core/utils/emailPlaceholder.ts` reads this shape (plus the older
// array-of-rows shapes) and degrades to an empty list for anything it does not
// recognise — it never fabricates a record.

export interface EmailPlaceholder {
  /** Backend variable identifier (e.g. `caseId`). Stable; rows without one are dropped. */
  key: string;
  /**
   * The text to insert into an email field — the backend's own token when it
   * supplies one, otherwise `{{key}}`. Never re-derived from the label.
   */
  token: string;
  /** English display label as sent by the backend (falls back to the key). */
  label: string;
  /** Thai display label; empty when the backend does not provide one. */
  labelTh: string;
  /**
   * Backend category identifier, verbatim (e.g. `case`, `customer`). Empty when
   * the payload has none — the selector then renders one ungrouped list.
   */
  category: string;
  /** Backend description, verbatim. Empty when absent. */
  description: string;
  /** Example value ("Case ID 1234"), when the backend supplies one. */
  example: string;
}

/** A category with its placeholders, in backend order. */
export interface EmailPlaceholderGroup {
  /** Category identifier; `""` for records the payload did not categorise. */
  category: string;
  placeholders: EmailPlaceholder[];
}
