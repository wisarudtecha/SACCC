// src/cms/components/message-history/MessageDetail.tsx
//
// The reading pane: who sent it, who received it, what it says.
//
// The ById response is the source of truth here rather than the list row, because a list
// projection is not a record (the same rule that made the Case Escalation list a summary).
//
// Every absent value renders the placeholder "-" instead of a blank line, and the body goes
// through MessageBodyRenderer, which is the only thing in the application that renders message
// markup.
import React, { useEffect, useId, useState } from "react";
import { Link } from "react-router-dom";
import { ChevronDown, ChevronUp, Mail } from "lucide-react";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { CaseMessageHistoryItem, MessageFolder } from "@/cms/types/caseMessage";
import { displayOrDash, formatMessageTimestamp, readRecipientList } from "@/cms/utils/caseMessageFormat";
import { shouldShowStatus } from "@/cms/utils/caseMessageStatus";
import { readChannelLabel } from "@/cms/utils/caseMessageChannel";
import { buildCaseDetailPath } from "@/cms/utils/caseBackTarget";
import MessageBodyRenderer from "./MessageBodyRenderer";
import MessageRecipients, { DETAIL_LABEL_CLASS } from "./MessageRecipients";
import MessageStatusBadge from "./MessageStatusBadge";
import type { MessageDetailState } from "./useMessageHistory";

export interface MessageDetailProps {
  item: CaseMessageHistoryItem | null;
  folder: MessageFolder;
  state: MessageDetailState;
  error: string;
  onRetry: () => void;
}

const joinRecipients = (values: string[] | null): string => readRecipientList(values).join(", ");

/**
 * Module scope on purpose: a component declared inside a render body is a new component
 * identity every render, which remounts its subtree and loses focus.
 */
const RetryButton: React.FC<{ onRetry: () => void }> = ({ onRetry }) => {
  const { t } = useTranslation();
  return (
    <Button variant="outline" size="sm" onClick={onRetry}>
      {t("message_history.list.retry")}
    </Button>
  );
};

const MessageDetail: React.FC<MessageDetailProps> = ({ item, folder, state, error, onRetry }) => {
  const { t } = useTranslation();
  const detailsId = useId();
  const [detailsOpen, setDetailsOpen] = useState(false);
  const detailId = item?.id ?? null;

  // A new message starts collapsed again, so the hidden rows never carry over from the last read.
  useEffect(() => {
    setDetailsOpen(false);
  }, [detailId]);

  if (state === "idle" || (!item && state !== "loading" && state !== "error")) {
    return (
      <p className="p-4 text-sm text-gray-500 dark:text-gray-400">
        {t("message_history.detail.select_prompt")}
      </p>
    );
  }

  if (state === "loading") {
    return (
      <p className="p-4 text-sm text-gray-500 dark:text-gray-400" aria-busy="true">
        {t("message_history.detail.loading")}
      </p>
    );
  }

  if (state === "error" || !item) {
    return (
      <div className="flex flex-col items-start gap-2 p-4 text-sm text-error-600 dark:text-error-400">
        <p>{error || t("message_history.detail.error")}</p>
        <RetryButton onRetry={onRetry} />
      </div>
    );
  }

  const subject = displayOrDash(item.data.subject);
  // "email" today; an unknown channel renders itself, and a blank one renders nothing.
  const channelLabel = readChannelLabel(item.channel, t);
  const isEmailChannel = item.channel.trim().toLowerCase() === "email";
  const timestamp = formatMessageTimestamp(item.createdAt);

  // Icon-only disclosure, placed right after the last address on the To row.
  const disclosureToggle = (
    <button
      type="button"
      data-testid="message-detail-toggle"
      aria-expanded={detailsOpen}
      aria-controls={detailsId}
      aria-label={t(detailsOpen ? "message_history.detail.collapse" : "message_history.detail.expand")}
      onClick={() => setDetailsOpen((open) => !open)}
      className="inline-flex h-6 w-6 shrink-0 items-center justify-center rounded-md text-gray-500 transition hover:bg-gray-200 hover:text-gray-800 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-400 dark:hover:bg-white/[0.08] dark:hover:text-white"
    >
      {detailsOpen ? (
        <ChevronUp className="h-3.5 w-3.5" aria-hidden="true" />
      ) : (
        <ChevronDown className="h-3.5 w-3.5" aria-hidden="true" />
      )}
    </button>
  );

  return (
    <article className="flex min-w-0 flex-col gap-3 p-4">
      <header className="flex min-w-0 flex-wrap items-start gap-2">
        {isEmailChannel ? (
          <Mail
            data-testid="message-detail-channel-icon"
            role="img"
            aria-label={channelLabel}
            className="mt-0.5 h-4 w-4 shrink-0 text-gray-400 dark:text-gray-500"
          />
        ) : channelLabel !== "" ? (
          <span className="mt-0.5 shrink-0 rounded-full bg-gray-100 px-1.5 py-0.5 text-xs text-gray-600 dark:bg-white/10 dark:text-gray-300">
            {channelLabel}
          </span>
        ) : null}

        <h3 className="min-w-0 flex-1 break-words text-base leading-6">
          <span className="font-semibold text-gray-900 dark:text-white">
            {t("message_history.detail.subject")}:
          </span>{" "}
          <span className="font-normal text-gray-600 dark:text-gray-300">{subject}</span>{" "}
          <span className="inline-flex flex-wrap items-center gap-2 align-middle">
            {shouldShowStatus(folder) && <MessageStatusBadge status={item.status} />}
            <span className="inline-flex items-center gap-1 text-xs font-normal text-gray-500 dark:text-gray-400">
              <span>{t("message_history.detail.case")}:</span>
              {item.caseId.trim() === "" ? (
                <span>-</span>
              ) : (
                /* The one link in this screen: to the case the message belongs to. It carries
                   `from=message-history` so that screen's own Back button returns here. The conversation
                   is preserved because THIS screen's position lives in its url, not in memory. */
                <Link
                  to={buildCaseDetailPath(item.caseId)}
                  className="font-medium text-brand-600 underline decoration-dotted hover:text-brand-700 dark:text-brand-400 dark:hover:text-brand-300"
                >
                  {item.caseId}
                </Link>
              )}
            </span>
          </span>
        </h3>
      </header>

      <div
        data-testid="message-detail-info"
        className="flex flex-col gap-2 rounded-lg bg-gray-100 p-3 dark:bg-white/5"
      >
        {/* From on the left and the date on the right share the first line; Date has no label. */}
        <div
          data-testid="message-detail-summary-row"
          className="flex items-start justify-between gap-2"
        >
          <div className="min-w-0 flex-1">
            {/* Inbox emphasises the sender. */}
            <MessageRecipients
              labelKey="message_history.detail.from"
              value={item.data.from ?? ""}
              emphasize={folder === "inbox"}
            />
          </div>
          <time
            data-testid="message-detail-date"
            dateTime={item.createdAt}
            aria-label={`${t("message_history.detail.date")}: ${timestamp}`}
            className="shrink-0 whitespace-nowrap text-sm text-gray-500 dark:text-gray-400"
          >
            {timestamp}
          </time>
        </div>

        {/* Sent emphasises the recipient; the disclosure arrow follows the last address. */}
        <MessageRecipients
          labelKey="message_history.detail.to"
          value={joinRecipients(item.data.to)}
          emphasize={folder === "sent"}
          trailing={disclosureToggle}
        />

        {/* The rest of the header sits behind the disclosure arrow. */}
        <div
          id={detailsId}
          data-testid="message-detail-extra"
          hidden={!detailsOpen}
          className={detailsOpen ? "flex flex-col gap-1" : "hidden"}
        >
          <MessageRecipients labelKey="message_history.detail.cc" value={joinRecipients(item.data.cc)} />
          <MessageRecipients labelKey="message_history.detail.bcc" value={joinRecipients(item.data.bcc)} />
          {/* `description` from the response body belongs to the reading pane only — a list row
              stays a scannable summary. Rendering it when present keeps messages without one clean
              instead of printing an empty "-" row on every email. */}
          {item.description.trim() !== "" && (
            <div className="flex gap-2 text-sm">
              <span className={DETAIL_LABEL_CLASS}>
                {t("message_history.detail.description")}
              </span>
              <span className="min-w-0 whitespace-pre-line break-words text-gray-700 dark:text-gray-200">
                {item.description}
              </span>
            </div>
          )}
        </div>
      </div>

      {/* The region's name is the BODY's, not the subject again: the heading above already reads
          the subject, and repeating it makes a screen reader announce the same line twice. */}
      <MessageBodyRenderer body={item.data.body} ariaLabel={t("message_history.detail.body")} />
    </article>
  );
};

export default MessageDetail;
