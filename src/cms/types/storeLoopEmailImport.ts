// src/cms/types/storeLoopEmailImport.ts
/**
 * Types for Stores' Loop Email import (`BulkUpdateStoreEmail`).
 *
 * This is a different operation from the roster import: it only writes the TO/CC
 * addresses of stores that already exist, and it never creates one. The payload
 * reflects that - there is no `created`, and a district with no store is counted as
 * `notFound` rather than as a skip.
 *
 * ── The confirmed wire payload ────────────────────────────────────────────────
 * From `src/cms/mocks/storeCURL.sh` (BulkUpdateStoreEmail entry), matching a real
 * response on 2026-12-04:
 *
 *   data: { Store: { BulkUpdateStoreEmail: {
 *     status: "0", msg: "Success", desc: "",
 *     data: {
 *       total: 2492, updated: 2371, notFound: 121, failed: 0, dryRun: false,
 *       issues: [{ row: 2264, distId: "110035", status: "notFound",
 *                  error: "no existing store with this District ID" }, ...]
 *     }
 *   } } }
 *
 * The `issues` element shape IS known here (unlike the roster import's empty sample),
 * so each entry is read field by field and shown as row + district + the server's own
 * sentence.
 */

/** The count fields BulkUpdateStoreEmail reports. Named exactly as the wire fields. */
export type StoreLoopEmailCountField = "total" | "updated" | "notFound" | "failed";

/**
 * What the backend reported, with absent fields genuinely absent.
 *
 * `Partial<Record<...>>` and not zeros: `notFound: 0` is a measurement ("every row
 * matched a store"), while a missing field is the server not saying - and the panel
 * renders a dash for the latter.
 */
export type StoreLoopEmailCounts = Partial<Record<StoreLoopEmailCountField, number>>;

/**
 * One entry of the response's `issues` array.
 *
 * Every field is optional and read defensively: the sample carried all four, but an
 * entry that names only a row is still worth showing, and an entry with nothing usable
 * is dropped rather than rendered as an empty line.
 */
export interface StoreLoopEmailIssue {
  /** 1-based row in the uploaded file, as the server counts it. */
  row?: number;
  /** The District ID the row named - the only column that identifies a row here. */
  distId?: string;
  /** The server's own status token for the row (`notFound` in the sample). */
  status?: string;
  /**
   * The server's own sentence. Rendered verbatim, never translated: it describes why
   * that particular row was not applied, and inventing a localized equivalent would
   * claim knowledge of the rule behind it.
   */
  error?: string;
}

/**
 * Everything the Loop Email panel renders.
 *
 * `issues` is `null` when the server sent no array at all, which is a different
 * statement from an empty array ("nothing to report"). `dryRun` is `null` when the
 * server did not send a boolean - defaulting a missing flag to `false` would announce a
 * simulation as a completed update.
 */
export interface StoreLoopEmailImportReport {
  counts: StoreLoopEmailCounts;
  issues: StoreLoopEmailIssue[] | null;
  dryRun: boolean | null;
}
