// src/cms/types/storeImport.ts
/**
 * Types for Stores' file import.
 *
 * The flow itself is generic (`@/core/components/import`); what is left here is what
 * an ImportStore response *means*.
 *
 * ── The confirmed wire payload ────────────────────────────────────────────────
 * A real response (2026-12-04, GraphQL transport) came back as:
 *
 *   data: { Store: { ImportStore: {
 *     status: "0", msg: "Success", desc: "",
 *     data: { total: 1, created: 0, updated: 1, skipped: 0, failed: 0,
 *             areaMatched: 1, dryRun: false, issues: [] }
 *   } } }
 *
 * `hybridBaseQuery` hands the caller the inner `{ status, msg, data, desc }`, so the
 * counts are read from `response.data`. Unlike ImportArea - whose counters are
 * per-level record counts that had to be re-derived into row totals - every field
 * here is already a row figure, so each tile shows exactly one number the server
 * sent. Nothing is summed or derived.
 */

/**
 * The count fields ImportStore reports.
 *
 * Named exactly as the wire fields, so this table stays an identity until the backend
 * renames something (see STORE_IMPORT_COUNT_FIELDS in
 * @/cms/utils/storeImportResponse, which is the one place a rename is applied).
 *
 * `issues` and `dryRun` are deliberately NOT in this union: they are not counts of
 * rows. `issues` is an array whose element shape is unconfirmed, so only its length
 * is read; `dryRun` is a three-state flag.
 */
export type StoreImportCountField =
  | "total"
  | "created"
  | "updated"
  | "skipped"
  | "failed"
  | "areaMatched";

/**
 * What the backend reported, with absent fields genuinely absent.
 *
 * `Partial<Record<...>>` and not a record with zeros: a field the server did not send
 * must render as a dash, never as "0", because a zero reads like a measurement of its
 * own - and on this screen that measurement would be "nothing was imported".
 */
export type StoreImportCounts = Partial<Record<StoreImportCountField, number>>;

/**
 * Everything Stores' result panel renders.
 *
 * `dryRun` is `null` when the server did not send a boolean: defaulting a missing flag
 * to `false` would present a simulation as a completed import.
 *
 * `issuesCount` is `null` when the server sent no `issues` array at all - which is a
 * different statement from "an empty array", where 0 issues is something the server
 * actually reported.
 */
export interface StoreImportReport {
  counts: StoreImportCounts;
  issuesCount: number | null;
  dryRun: boolean | null;
}
