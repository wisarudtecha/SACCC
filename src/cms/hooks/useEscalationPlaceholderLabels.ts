// src/cms/case-escalation/hooks/useEscalationPlaceholderLabels.ts
/**
 * `{{key}}` -> label in the active language, from the ONE shared placeholder read.
 *
 * Two surfaces need this map: the subject field (to draw `{{key}}` as a label) and the
 * preview (to substitute a demo value / `[label]`). Both get it from here rather than
 * each building its own, and it is memoised on the placeholders array and the language -
 * a fresh object every render would redraw every badge on every keystroke.
 */
import { useMemo } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { resolveEmailPlaceholderLabel } from "@/core/utils/emailPlaceholder";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";

export const useEscalationPlaceholderLabels = (
  source: EmailPlaceholderSource
): Record<string, string> => {
  const { language } = useTranslation();

  return useMemo(() => {
    const byKey: Record<string, string> = {};
    for (const placeholder of source.placeholders) {
      byKey[placeholder.key] = resolveEmailPlaceholderLabel(placeholder, language);
    }
    return byKey;
  }, [source.placeholders, language]);
};
