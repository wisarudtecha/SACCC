// src/cms/components/message-history/MessageStatusBadge.tsx
//
// The outbound status. Rendering is gated by the caller (`shouldShowStatus(folder)`), so this
// component is never mounted for an Inbound message — whose status has no confirmed meaning and
// must not be interpreted at all.
//
// The label is TEXT, never a colour alone: "Sent successfully" is a sentence, and colour is not
// available to every reader.
import React from "react";
import Badge from "@/core/components/ui/badge/Badge";
import type { BadgeColor } from "@/core/components/ui/badge/Badge";
import { useTranslation } from "@/core/hooks/useTranslation";
import { readOutboundStatus } from "@/cms/utils/caseMessageStatus";

export interface MessageStatusBadgeProps {
  /** The raw API value. Interpreted only here, only for outbound messages. */
  status: unknown;
}

const COLOR_BY_TONE: Record<"pending" | "sent" | "failed" | "unknown", BadgeColor> = {
  pending: "warning",
  sent: "success",
  failed: "error",
  unknown: "secondary"
};

const MessageStatusBadge: React.FC<MessageStatusBadgeProps> = ({ status }) => {
  const { t } = useTranslation();
  const mapped = readOutboundStatus(status);

  return (
    <Badge variant="light" color={COLOR_BY_TONE[mapped.tone]} size="xs" className="shrink-0">
      {t(mapped.labelKey)}
    </Badge>
  );
};

export default MessageStatusBadge;
