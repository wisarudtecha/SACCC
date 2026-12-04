// /src/cms/utils/storeImportMessages.ts
/**
 * How the Stores module phrases the outcome of its two bulk uploads.
 *
 * Shared by both import definitions (the roster import and the Loop Email import)
 * because the BFF answers both with the same envelope and the same bare
 * `msg: "Success"`. Kept out of either config file so one import cannot drift from the
 * other, and out of `core` because the wording decision belongs to this module.
 */
import { resolveApiError } from "@/cms/utils/apiResponse";
import { readGraphQLErrorMessage } from "@/core/utils/apiResponseStatus";

/**
 * A bare acknowledgement is not a sentence.
 *
 * The BFF answers a successful import with `msg: "Success"`. Printed under a Thai
 * heading it reads like an unfinished screen, so the module's own sentence is used
 * instead.
 *
 * Returns `fallback`, NOT `null`. That is the whole point, and it was learnt in a
 * browser: `useFileImport` reads a falsy return as "this module has no wording" and
 * then tries the response's own `msg` - exactly the "Success" this function exists to
 * suppress. Returning `null` left the acknowledgement on screen and in the toast.
 *
 * The token list is a guess about wording, not a verified contract - **OPEN QUESTION**
 * for the owner: once a real response says something else, extend this list from it.
 */
const ACKNOWLEDGEMENT_MESSAGES = new Set(["success", "ok", "done", "completed", "finished"]);

/** The server's own wording when it says something, the module's sentence otherwise. */
export const pickStoreImportSuccessMessage = (
  serverMessage: string,
  fallback: string
): string => {
  const message = (serverMessage ?? "").trim();

  if (!message || ACKNOWLEDGEMENT_MESSAGES.has(message.toLowerCase())) {
    return fallback;
  }

  return serverMessage;
};

/**
 * The sentence to show for a rejected upload, from the envelope the BFF sent.
 *
 * `msg` is the human sentence and `desc` is supplementary detail - a real rejection
 * carried `msg: "District ID 9999 does not exist in this organisation"` with
 * `desc: "row 2"`. `resolveApiError` looks for `desc` before `msg`, so the panel showed
 * only "row 2" and the actionable line disappeared (seen in a browser, not in a test).
 *
 * So: `msg` first, with `desc` appended in brackets when it adds something. Returning
 * `null` leaves the decision to the shared chain, which still covers the shapes this
 * does not (`{message}` on the REST path, a GraphQL `errors[]` array).
 */
export const readStoreImportFailureMessage = (error: unknown): string | null => {
  const envelope = (error as { data?: { msg?: unknown; desc?: unknown } | null } | null)?.data;
  const msg = typeof envelope?.msg === "string" ? envelope.msg.trim() : "";
  const desc = typeof envelope?.desc === "string" ? envelope.desc.trim() : "";

  if (msg && desc && desc !== msg) {
    return `${msg} (${desc})`;
  }

  return msg || desc || null;
};

/**
 * The whole failure chain both imports use, in one place.
 *
 * Order matters and is documented above; `readGraphQLErrorMessage` is last because a
 * GraphQL rejection carries its only actionable line in `errors[]`, which
 * `resolveApiError` does not read.
 */
export const resolveStoreImportErrorMessage = (error: unknown): string | null =>
  readStoreImportFailureMessage(error)
  || resolveApiError(error)
  || readGraphQLErrorMessage(error)
  || null;
