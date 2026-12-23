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
import React from "react";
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
  const source = useEmailPlaceholders();
  // The mode tabs are intentionally hidden: Compose manually is not offered right now, so the
  // panel opens straight into the escalation preview. `initialMode` stays for the compose code
  // path and its tests until the mode selector returns.
  const mode = initialMode;

  return (
    <div className="flex min-h-0 flex-1 flex-col gap-3">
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
