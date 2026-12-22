// src/cms/utils/caseMessageStatus.ts
//
// The ONE place a message status is interpreted, and it applies to Outbound only.
//
// Confirmed by the backend: 0 = waiting to send, 1 = sent successfully, 2 = send failed. Nothing
// else is known, so anything else is reported as Unknown rather than guessed at — and "Sent
// successfully" is NOT delivery, not an open, not a read receipt, none of which the API contract
// supports.
//
// Inbound has NO confirmed meaning for its status field, so there is deliberately no inbound
// mapper in this module: `shouldShowStatus` is false for the Inbox and no badge is rendered.
// A missing function is harder to call by accident than one that happens to answer "pending".
import type { MessageFolder } from "@/cms/types/caseMessage";

export type OutboundStatusTone = "pending" | "sent" | "failed" | "unknown";

export interface OutboundStatus {
  tone: OutboundStatusTone;
  /** Catalog key; the wording lives in the i18n catalogs, not here. */
  labelKey: string;
}

const PENDING_STATUS: OutboundStatus = {
  tone: "pending",
  labelKey: "message_history.status.pending"
};

const SENT_STATUS: OutboundStatus = {
  tone: "sent",
  labelKey: "message_history.status.sent"
};

const FAILED_STATUS: OutboundStatus = {
  tone: "failed",
  labelKey: "message_history.status.failed"
};

const UNKNOWN_STATUS: OutboundStatus = {
  tone: "unknown",
  labelKey: "message_history.status.unknown"
};

/**
 * The outbound status for display.
 *
 * Strict equality on purpose: the payload's `status` is a JSON number, so a string `"1"` is not
 * evidence of a sent message and falls through to Unknown.
 */
export const readOutboundStatus = (status: unknown): OutboundStatus => {
  if (status === 0) {
    return { ...PENDING_STATUS };
  }
  if (status === 1) {
    return { ...SENT_STATUS };
  }
  if (status === 2) {
    return { ...FAILED_STATUS };
  }
  return { ...UNKNOWN_STATUS };
};

/** Whether the active folder displays a status badge at all. */
export const shouldShowStatus = (folder: MessageFolder): boolean => folder === "sent";
