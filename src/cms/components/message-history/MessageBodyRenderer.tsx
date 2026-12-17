// src/cms/components/message-history/MessageBodyRenderer.tsx
//
// The reading pane for one email body. It decides ONCE which of the two renderings applies and
// then stays out of the way:
//
//   - plain text  -> the body verbatim in a `whitespace-pre-wrap` region, which is what keeps
//                    CRLF, blank lines and ">" quoted indentation (the captured payload's
//                    shape) without ever being interpreted as markup;
//   - html        -> React elements from the allowlist re-emitter in `messageBodyNodes.tsx`;
//                    never `dangerouslySetInnerHTML`, so nothing in the body can execute or
//                    restyle the application.
//
// The container is deliberately isolated: `min-w-0` + `overflow-hidden` + `break-words` stop a
// 600px table or one long unbroken URL from widening the case screen, and tables scroll inside
// their own box instead of stretching the page.
import React, { useMemo } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { detectMessageBodyKind } from "@/cms/utils/messageBodyKind";
import { buildMessageBodyNodes } from "./messageBodyNodes";

export interface MessageBodyRendererProps {
  /** The body exactly as the API returned it. Never modified here. */
  body: string;
  /** Accessible name for the reading region. */
  ariaLabel: string;
}

const MessageBodyRenderer: React.FC<MessageBodyRendererProps> = ({ body, ariaLabel }) => {
  const { t } = useTranslation();

  const kind = useMemo(() => detectMessageBodyKind(body), [body]);
  const rendered = useMemo(
    () => (kind === "html" ? buildMessageBodyNodes(body) : null),
    [kind, body]
  );

  return (
    <div
      role="region"
      aria-label={ariaLabel}
      // `pre` keeps its own whitespace, so one long line in it would be clipped by
      // `overflow-hidden`; it scrolls on its own instead. Tables are capped at the container.
      className="min-w-0 max-w-full overflow-hidden break-words text-sm text-gray-900 dark:text-gray-100 [&_pre]:overflow-x-auto [&_table]:max-w-full"
    >
      {kind === "html" && rendered ? (
        <div className="space-y-2">{rendered.nodes}</div>
      ) : (
        <div className="whitespace-pre-wrap break-words font-normal">{body}</div>
      )}

      {rendered && rendered.droppedImages > 0 && (
        <p className="mt-2 text-xs text-gray-500 dark:text-gray-400">
          {t("message_history.body.images_blocked")}
        </p>
      )}
    </div>
  );
};

export default MessageBodyRenderer;
