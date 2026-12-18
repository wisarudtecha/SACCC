// src/cms/components/message-history/send/useSendEmailSubmission.ts
//
// The send itself, once, for both modes: validate is the caller's job (it owns the fields), and
// everything after "the reader confirmed" is here.
//
// THE THREE THINGS THIS HOOK GUARANTEES
// -------------------------------------
// 1. NOTHING IS SENT WITHOUT A CONFIRMATION. `requestSend` only stores the draft; the request leaves
//    `confirm`.
// 2. ONE CLICK IS ONE REQUEST. `isSending` gates `confirm`, so a double click cannot become two
//    emails, and the payload is built once from the confirmed draft.
// 3. THE VERDICT COMES FROM THE ENVELOPE. A rejected send arrives as HTTP 200 with `status: "401"`,
//    which `readSendOutcome` calls a failure; only then is the caller's `onFailure` run (so a preview
//    item is marked failed and its draft is kept for the reader). Nothing retries on its own.
import { useCallback, useRef, useState } from "react";
import { useSendCaseEscalationManualMutation } from "@/cms/store/api/caseEscalationSendApi";
import { readMutationError } from "@/core/utils/apiResponseStatus";
import type { SendEmailDraft } from "./previewDraftState";
import { buildSendCaseEscalationInput, readSendOutcome, type SendOutcome } from "./sendEmailModel";

export interface SendEmailLifecycle {
  /** Called immediately before the request leaves, e.g. to mark an item as sending. */
  onStart?: () => void;
  /** Called only when the backend confirmed the email. */
  onSuccess?: (message: string) => void;
  /** Called on any refusal, with the server's wording. The draft is untouched. */
  onFailure?: (message: string) => void;
}

export interface SendEmailSubmission {
  /** The draft waiting for confirmation, or `null`. */
  pendingDraft: SendEmailDraft | null;
  isSending: boolean;
  /** The last verdict, for the result region. `null` until something was sent. */
  result: SendOutcome | null;
  requestSend: (draft: SendEmailDraft, lifecycle?: SendEmailLifecycle) => void;
  cancel: () => void;
  confirm: () => Promise<void>;
  /** Clearing the verdict, e.g. when the panel closes. */
  reset: () => void;
}

export const useSendEmailSubmission = (caseId: string): SendEmailSubmission => {
  const [sendMutation] = useSendCaseEscalationManualMutation();

  const [pendingDraft, setPendingDraft] = useState<SendEmailDraft | null>(null);
  const [isSending, setIsSending] = useState(false);
  const [result, setResult] = useState<SendOutcome | null>(null);

  // Callbacks are held in a ref: they are not part of the request, and a caller that passes an inline
  // arrow must not be able to change them mid-flight.
  const lifecycleRef = useRef<SendEmailLifecycle>({});
  const sendingRef = useRef(false);

  const requestSend = useCallback((draft: SendEmailDraft, lifecycle: SendEmailLifecycle = {}) => {
    lifecycleRef.current = lifecycle;
    setPendingDraft(draft);
    setResult(null);
  }, []);

  const cancel = useCallback(() => {
    setPendingDraft(null);
    lifecycleRef.current = {};
  }, []);

  const confirm = useCallback(async () => {
    if (!pendingDraft || sendingRef.current) {
      return;
    }
    const draft = pendingDraft;
    const lifecycle = lifecycleRef.current;
    sendingRef.current = true;
    setIsSending(true);
    setPendingDraft(null);
    lifecycle.onStart?.();

    try {
      const response = await sendMutation(buildSendCaseEscalationInput(caseId, draft)).unwrap();
      const outcome = readSendOutcome(response);
      setResult(outcome);
      if (outcome.ok) {
        lifecycle.onSuccess?.(outcome.message);
      } else {
        lifecycle.onFailure?.(outcome.message);
      }
    } catch (error) {
      const message = readMutationError(error);
      setResult({ ok: false, message });
      lifecycle.onFailure?.(message);
    } finally {
      sendingRef.current = false;
      setIsSending(false);
    }
  }, [caseId, pendingDraft, sendMutation]);

  const reset = useCallback(() => {
    setResult(null);
  }, []);

  return { pendingDraft, isSending, result, requestSend, cancel, confirm, reset };
};
