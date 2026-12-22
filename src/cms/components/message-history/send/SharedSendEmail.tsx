// src/cms/components/message-history/send/SharedSendEmail.tsx
//
// The one send surface both entry points mount: Case Detail and the case-scoped Message History. It
// owns the MODE (preview or compose) and nothing else — each mode is its own component, so switching
// between them cannot leak state, and compose never asks for a preview.
//
// The children are mounted lazily on purpose. `useEscalationPreview` lives inside the preview panel
// and inside compose for the Message Template recipients; manual compose sends only what the sender
// typed, so the preview read never leaks into a manual email.
//
// The placeholder definitions come from the ONE shared read (`useEmailPlaceholders`), the same source
// the escalation configuration screens use, so a field offered here is the field the backend knows.
import React, { useState } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useEmailPlaceholders } from "@/core/components/email-placeholder/useEmailPlaceholders";
import type { SendEmailNotify } from "./sendEmailModel";
import SendEmailComposeMode from "./SendEmailComposeMode";
import SendEmailPreviewMode from "./SendEmailPreviewMode";

export type SendEmailMode = "preview" | "compose";

export interface SharedSendEmailProps {
  /** The case the email belongs to. Never empty: sending is only reachable from a case. */
  caseId: string;
  /** Called after a confirmed, successful send — the caller refreshes the Sent list. */
  onSent: () => void;
  /** Which mode opens first. Preview when the backend can prepare one. */
  initialMode?: SendEmailMode;
  /** Surfaces the send result (a toast, in the drawer). */
  notify?: SendEmailNotify;
}

const SharedSendEmail: React.FC<SharedSendEmailProps> = ({
  caseId,
  onSent,
  initialMode = "preview",
  notify
}) => {
  const { t } = useTranslation();
  const [mode, setMode] = useState<SendEmailMode>(initialMode);
  const source = useEmailPlaceholders();

  const modeButton = (value: SendEmailMode, labelKey: string) => (
    <button
      type="button"
      aria-pressed={mode === value}
      data-mode={value}
      onClick={() => setMode(value)}
      className={`rounded-lg px-3 py-1.5 text-xs font-medium transition focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 ${
        mode === value
          ? "bg-white text-brand-700 shadow-theme-xs ring-1 ring-inset ring-brand-200 dark:bg-gray-900 dark:text-brand-300 dark:ring-brand-800"
          : "text-gray-600 hover:text-gray-900 dark:text-gray-300 dark:hover:text-white"
      }`}
    >
      {t(labelKey)}
    </button>
  );

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div
          role="group"
          aria-label={t("message_history.send.mode.label")}
          className="inline-flex items-center gap-1 rounded-lg bg-gray-50 p-0.5 dark:bg-white/[0.04]"
        >
          {modeButton("preview", "message_history.send.mode.preview")}
          {modeButton("compose", "message_history.send.mode.compose")}
        </div>
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("message_history.send.scope_case", { caseId })}
        </p>
      </div>

      <div className="min-h-0 flex-1 overflow-y-auto overscroll-contain pe-1">
        {mode === "preview" ? (
          <SendEmailPreviewMode caseId={caseId} source={source} onSent={onSent} notify={notify} />
        ) : (
          <SendEmailComposeMode caseId={caseId} source={source} onSent={onSent} notify={notify} />
        )}
      </div>
    </div>
  );
};

export default SharedSendEmail;
