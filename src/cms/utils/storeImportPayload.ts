// /src/cms/utils/storeImportPayload.ts
/**
 * The one step both of Stores' uploads need before their counters can be read: getting
 * the payload out of whichever shape the transport resolved with.
 *
 * GraphQL hands over the whole `{ status, msg, data, desc }` envelope; REST hands over
 * the bare payload (`normalizeToApiResponse` already unwrapped it). `?? response` is what
 * covers both in one expression, and taking `.data` when it is absent simply yields the
 * payload itself.
 *
 * Shared rather than copied into each import definition: the roster import and the Loop
 * Email import answer the same envelope, and two copies of this rule is exactly how one
 * of them starts misreading the other transport.
 */

/**
 * A store upload's payload, or `null` when the response carried no object at all.
 *
 * `Record<string, unknown>` rather than a named interface on purpose: the counters are
 * not all known ahead of time (the roster import's arrived later, from a real response),
 * and a guessed interface would be a claim nobody verified.
 */
export type StoreImportPayload = Record<string, unknown> | null;

/** Unwraps `data` from whichever shape the transport returned. */
export const unwrapStoreImportPayload = (response: unknown): StoreImportPayload => {
  const payload = (response as { data?: unknown } | null)?.data ?? response;

  return payload && typeof payload === "object"
    ? payload as Record<string, unknown>
    : null;
};
