// src/cms/components/message-history/MessageRecipients.tsx
//
// One labelled line of the message header. Deliberately dumb: the caller decides which addresses
// to show (a single sender, or a joined recipient list), and an absent value renders the neutral
// placeholder rather than a blank gap.
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { displayOrDash } from "@/cms/utils/caseMessageFormat";

export interface MessageRecipientsProps {
  /** Catalog key for the label, e.g. `message_history.detail.from`. */
  labelKey: string;
  /** Already-formatted value; empty or blank renders "-". */
  value: string;
  /** Visually emphasises the party this folder is about (From in Inbox, To in Sent). */
  emphasize?: boolean;
}

const MessageRecipients: React.FC<MessageRecipientsProps> = ({ labelKey, value, emphasize = false }) => {
  const { t } = useTranslation();
  const shown = displayOrDash(value);

  return (
    <div className="flex gap-2 text-sm">
      <span className="w-16 shrink-0 text-gray-500 dark:text-gray-400">{t(labelKey)}</span>
      <span
        className={`min-w-0 break-words ${
          emphasize ? "font-semibold text-gray-900 dark:text-white" : "text-gray-700 dark:text-gray-200"
        }`}
      >
        {shown}
      </span>
    </div>
  );
};

export default MessageRecipients;
