// src/cms/utils/caseMessageStatus.ts
//
// The ONE place a message status is interpreted, and it applies to Outbound only.
//
// Confirmed by the backend: 0 = New, 1 = Sent successfully. Nothing else is known, so anything
// else is reported as Unknown rather than guessed at — and "Sent successfully" is NOT delivery,
// not an open, not a read receipt, none of which the API contract supports.
//
// Inbound has NO confirmed meaning for its status field, so there is deliberately no inbound
// mapper in this module: `shouldShowStatus` is false for the Inbox and no badge is rendered.
// A missing function is harder to call by accident than one that happens to answer "New".
import type { MessageFolder } from "@/cms/types/caseMessage";

export type OutboundStatusTone = "new" | "sent" | "unknown";

export interface OutboundStatus {
  tone: OutboundStatusTone;
  /** Catalog key; the wording lives in the i18n catalogs, not here. */
  labelKey: string;
}

const NEW_STATUS: OutboundStatus = {
  tone: "new",
  labelKey: "message_history.status.new"
};

const SENT_STATUS: OutboundStatus = {
  tone: "sent",
  labelKey: "message_history.status.sent"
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
    return { ...NEW_STATUS };
  }
  if (status === 1) {
    return { ...SENT_STATUS };
  }
  return { ...UNKNOWN_STATUS };
};

/** Whether the active folder displays a status badge at all. */
export const shouldShowStatus = (folder: MessageFolder): boolean => folder === "sent";
