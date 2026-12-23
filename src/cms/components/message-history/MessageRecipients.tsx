// src/cms/components/message-history/MessageRecipients.tsx
//
// One labelled line of the message header. Deliberately dumb: the caller decides which addresses
// to show (a single sender, or a joined recipient list), and an absent value renders the neutral
// placeholder rather than a blank gap.
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { displayOrDash } from "@/cms/utils/caseMessageFormat";

/**
 * Shared label-column styling for every detail row, including the hand-written Case and
 * Description rows in `MessageDetail`. One constant so a new row cannot drift back to `w-16`
 * and misalign its value column.
 */
export const DETAIL_LABEL_CLASS = "w-24 shrink-0 text-gray-500 dark:text-gray-400";

export interface MessageRecipientsProps {
  /** Catalog key for the label, e.g. `message_history.detail.from`. */
  labelKey: string;
  /** Already-formatted value; empty or blank renders "-". */
  value: string;
  /** Visually emphasises the party this folder is about (From in Inbox, To in Sent). */
  emphasize?: boolean;
  /** Inline control rendered right after the value (e.g. the disclosure arrow on the To row). */
  trailing?: React.ReactNode;
}

const MessageRecipients: React.FC<MessageRecipientsProps> = ({
  labelKey,
  value,
  emphasize = false,
  trailing
}) => {
  const { t } = useTranslation();
  const shown = displayOrDash(value);

  return (
    <div className="flex gap-2 text-sm">
      {/* `w-24`, not `w-16`: "Description" is wider than 4rem, and a fixed-width label overflows
          straight into the value (no gap remains). Every row shares this width so the value
          column stays aligned. */}
      <span className={DETAIL_LABEL_CLASS}>{t(labelKey)}</span>
      <span
        className={`min-w-0 break-words ${
          emphasize ? "font-semibold text-gray-900 dark:text-white" : "text-gray-700 dark:text-gray-200"
        }`}
      >
        {shown}
        {trailing && <span className="ms-1 inline-flex align-middle">{trailing}</span>}
      </span>
    </div>
  );
};

export default MessageRecipients;
