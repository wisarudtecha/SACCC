// src/cms/types/caseMessage.ts
//
// Shared model for Message History (Inbox / Sent). Inbound and Outbound answer with the
// same response structure, so there is ONE model — but their `status` fields do NOT share a
// meaning, which is why only the outbound one is ever interpreted
// (`src/cms/utils/caseMessageStatus.ts`).
//
// Every nullable field really can arrive null: the captured payload in
// `src/core/mocks/messageHistoryCURL.sh` contains `"to": null`, `"cc": null`, `"bcc": null`
// and `"body": ""`. Nothing here may assume a recipient list exists.

/** Which folder the user is looking at. Decided by the REQUEST, never by a row's `direction`. */
export type MessageFolder = "inbox" | "sent";

/** The two directions the backend may report. Only ever read for display, if at all. */
export type MessageDirection = "inbound" | "outbound";

/** The email itself, as the backend stores it. `body` may be HTML or plain text. */
export interface CaseMessageContent {
  from: string | null;
  to: string[] | null;
  cc: string[] | null;
  bcc: string[] | null;
  subject: string;
  body: string;
}

/** One message, as it appears in a list row and as the ById response's payload. */
export interface CaseMessageHistoryItem {
  /** Message UUID. This is the identifier the ById operations take. */
  id: string;
  caseId: string;
  channel: string;
  /**
   * NOT used to decide the folder. The captured OUTBOUND list answers
   * `"direction": "inbound"` on every row, so trusting this field would empty the Sent tab.
   */
  direction: string;
  /** `customer_reply`, etc. Optional metadata; not shown by default. */
  source: string;
  /**
   * Preserved raw. Only the outbound meaning is confirmed (0 = waiting to send,
   * 1 = sent successfully, 2 = send failed); inbound has no confirmed meaning and is
   * never displayed.
   */
  status: number | null;
  /**
   * Free-text description carried in the response body. Shown in the reading pane only,
   * never in a list row; `""` when the server did not send one.
   */
  description: string;
  /** Optional: links a reply to the message it answers. */
  parentMessageId: string | null;
  /** UTC timestamp, e.g. "2026-12-17T05:04:05Z". Rendered through `formatDate`. */
  createdAt: string;
  data: CaseMessageContent;
}

/** One page of a List response, in the terms the screen needs. */
export interface CaseMessageListPage {
  items: CaseMessageHistoryItem[];
  currentPage: number;
  pageSize: number;
  totalFiltered: number;
  totalPage: number;
}

/** The List input. `caseId: ""` means global; the field is always sent. */
export interface CaseMessageListParams {
  caseId: string;
  start: number;
  length: number;
}
