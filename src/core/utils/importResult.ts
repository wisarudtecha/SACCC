// /src/core/utils/importResult.ts
/**
 * Reading the message out of an import response or rejection.
 *
 * An import answers with `{ status, msg, data, desc }` on the GraphQL transport and
 * with the bare payload on REST, and a rejection can arrive in three shapes: the
 * envelope in `error.data`, a GraphQL `errors` array, or a transport failure with
 * no message at all. These two functions put that in one place so every importer
 * reports the server's own wording when there is any.
 *
 * The success-output rule (a bare "Success" acknowledgement is not a sentence) is a
 * *module* decision and lives with the module - see
 * `pickAreaImportSuccessMessage` in the Area config.
 */
import type { EnvelopeLike } from "@/core/utils/apiResponseStatus";
import {
  readEnvelopeMessage,
  readGraphQLErrorMessage
} from "@/core/utils/apiResponseStatus";

/** The message an import response carries, or "" when it carries none. */
export const readImportSuccessMessage = (response: unknown): string =>
  readEnvelopeMessage(
    (response && typeof response === "object" ? response : null) as EnvelopeLike | null
  );

/**
 * The most useful sentence for a failed import, or `fallback`.
 *
 * Order, and why:
 *   1. the envelope inside `error.data` - what a rejected RTK mutation carries;
 *   2. the error object's own `message`/`desc`/`msg`/`error` - a `FetchBaseQueryError`
 *      puts e.g. "No GraphQL mapping found" in `error`;
 *   3. an `Error`'s message - a module's own parser throwing;
 *   4. a GraphQL `errors[0].message` - what `graphqlBaseQuery` answers with when the
 *      server rejected the document (a wrong input-type name shows up only here);
 *   5. the caller's translated sentence.
 */
export const readImportFailureMessage = (error: unknown, fallback = ""): string => {
  const record = (error && typeof error === "object" ? error : null) as
    | (EnvelopeLike & { error?: unknown; data?: unknown })
    | null;

  const fromEnvelope = readEnvelopeMessage(record?.data as EnvelopeLike | undefined);
  if (fromEnvelope) {
    return fromEnvelope;
  }

  const own = readEnvelopeMessage(record);
  if (own) {
    return own;
  }

  if (typeof record?.error === "string" && record.error.trim() !== "") {
    return record.error;
  }

  if (error instanceof Error && error.message.trim() !== "") {
    return error.message;
  }

  const fromGraphQL = readGraphQLErrorMessage(error);
  if (fromGraphQL) {
    return fromGraphQL;
  }

  return fallback;
};
