// src/cms/components/message-history/MessageListItem.tsx
//
// One row of the list. The whole row is a single button, so the whole row is the click target and
// the keyboard target (the accessibility minimum is 24px; this row is far taller).
//
// What the row shows depends on the folder, and only on the folder passed in — never on the row's
// own `direction` field, which the captured outbound payload reports as "inbound":
//   - Inbox: the sender is what the reader scans for, so it leads;
//   - Sent: the first recipient leads, with a "+N" count for the rest.
// A status badge appears for Sent only: the Inbound status has no confirmed meaning.
import React from "react";
import { Mail } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { CaseMessageHistoryItem, MessageFolder } from "@/cms/types/caseMessage";
import {
  additionalRecipientCount,
  displayOrDash,
  displaySubject,
  formatMessageTimestamp,
  primaryRecipient
} from "@/cms/utils/caseMessageFormat";
import { readOutboundStatus, shouldShowStatus } from "@/cms/utils/caseMessageStatus";
import { readChannelLabel } from "@/cms/utils/caseMessageChannel";
import MessageStatusBadge from "./MessageStatusBadge";

export interface MessageListItemProps {
  item: CaseMessageHistoryItem;
  folder: MessageFolder;
  selected: boolean;
  onSelect: (id: string) => void;
}

const MessageListItem: React.FC<MessageListItemProps> = ({ item, folder, selected, onSelect }) => {
  const { t } = useTranslation();

  const party = folder === "inbox"
    ? displayOrDash(item.data.from)
    : primaryRecipient(item);
  const extraRecipients = folder === "sent" ? additionalRecipientCount(item) : 0;
  const subject = displaySubject(item, t("message_history.list.no_subject"));
  const timestamp = formatMessageTimestamp(item.createdAt);
  const caseId = displayOrDash(item.caseId);
  // "email" today; an unknown channel renders itself, and a blank one renders nothing.
  const channelLabel = readChannelLabel(item.channel, t);
  const isEmailChannel = item.channel.trim().toLowerCase() === "email";

  // The accessible name spells out what the row says, so a screen reader hears a whole row
  // rather than a bare sender. It must include the STATUS and the CHANNEL: `aria-label` replaces
  // the row's text for assistive tech, so anything only drawn is never announced.
  const accessibleName = [
    party,
    extraRecipients > 0 ? t("message_history.list.more_recipients").replace("_COUNT_", String(extraRecipients)) : "",
    subject,
    channelLabel,
    shouldShowStatus(folder) ? t(readOutboundStatus(item.status).labelKey) : "",
    caseId,
    timestamp
  ]
    .filter(part => part !== "")
    .join(", ");

  return (
    <li>
      <button
        type="button"
        onClick={() => onSelect(item.id)}
        aria-current={selected ? "true" : undefined}
        aria-label={accessibleName}
        className={`flex min-h-6 w-full flex-col gap-1 border-s-2 px-3 py-2 text-left transition-colors ${
          selected
            ? "border-brand-500 bg-brand-50 dark:bg-brand-500/10"
            : "border-transparent hover:bg-gray-50 dark:hover:bg-white/5"
        }`}
      >
        <span className="flex items-start justify-between gap-2">
          <span className="flex min-w-0 items-center gap-1.5">
            {isEmailChannel && (
              <Mail
                data-testid="message-list-channel-icon"
                className="h-3.5 w-3.5 shrink-0 text-gray-400 dark:text-gray-500"
                aria-hidden="true"
              />
            )}
            <span className="min-w-0 truncate text-sm font-semibold text-gray-900 dark:text-white">
              {party}
            </span>
          </span>
          <span className="flex shrink-0 items-center gap-1">
            {extraRecipients > 0 && (
              <span
                className="text-xs text-gray-500 dark:text-gray-400"
                aria-label={t("message_history.list.more_recipients")}
              >
                {`+${extraRecipients}`}
              </span>
            )}
            {folder === "sent" && <MessageStatusBadge status={item.status} />}
          </span>
        </span>

        <span className="min-w-0 truncate text-xs text-gray-500 dark:text-gray-400">{subject}</span>

        <span className="flex flex-wrap items-center gap-2 text-xs text-gray-500 dark:text-gray-400">
          {channelLabel !== "" && !isEmailChannel && (
            <>
              <span className="rounded-full bg-gray-100 px-1.5 py-0.5 dark:bg-white/10">
                {channelLabel}
              </span>
              <span aria-hidden="true">·</span>
            </>
          )}
          <span className="font-medium">{t("message_history.list.case")}</span>
          <span>{caseId}</span>
          <span aria-hidden="true">·</span>
          <span>{timestamp}</span>
        </span>
      </button>
    </li>
  );
};

export default MessageListItem;
