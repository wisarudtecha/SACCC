// src/cms/case-escalation/components/EscalationLevelPreview.tsx
/**
 * What one Level's email will read like once the backend substitutes its data fields.
 *
 * Presentational, and shared by both places that show a preview:
 *   - the editor, where the "preview" action opens it in a small dialog per Level;
 *   - the View dialog, which renders it inline for every Level of the configuration.
 *
 * Two rules, both inherited from the Email Template screen:
 *   - a `{{key}}` is NEVER printed. The subject is substituted with a demo value, and
 *     the template body is rendered through `RichTextPreview`, which substitutes the
 *     same way and re-emits only allowlisted elements (never `innerHTML`);
 *   - the values are FRONTEND fixtures, so the caller must label the panel as sample
 *     data - the hint under each block does that.
 */
import React, { useMemo } from "react";
import { RichTextPreview } from "@/core/components/rich-text";
import { useTranslation } from "@/core/hooks/useTranslation";
import { isRichTextHtmlEmpty } from "@/core/utils/richTextSchema";
import { createPreviewTokenResolver, resolvePreviewText } from "@/core/utils/messageTemplatePreview";

export interface EscalationLevelPreviewProps {
  /** The Level's subject, possibly containing `{{key}}` tokens. */
  subject: string;
  /** `{{key}}` -> label in the active language. Must be memoised by the caller. */
  labels: Record<string, string>;
  /** The selected template's stored HTML, or `null` when none is chosen. */
  templateBody: string | null;
  /** Shown when no template is chosen, so the panel explains itself. */
  noTemplateLabel: string;
  /** Id used for aria wiring when several previews are on one page. */
  headingId?: string;
}

const EscalationLevelPreview: React.FC<EscalationLevelPreviewProps> = ({
  subject,
  labels,
  templateBody,
  noTemplateLabel,
  headingId
}) => {
  const { t } = useTranslation();

  const resolvePreviewToken = useMemo(() => createPreviewTokenResolver(labels), [labels]);

  const previewSubject = resolvePreviewText(subject, resolvePreviewToken);
  const hasBody = Boolean(templateBody) && !isRichTextHtmlEmpty(templateBody ?? "");

  return (
    <div className="flex flex-col gap-3">
      <div>
        <h5
          id={headingId}
          className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
        >
          {t("crud.case_escalation.preview.subject")}
        </h5>
        {previewSubject.trim() ? (
          <p className="rounded-lg border border-gray-200 bg-white px-3 py-2 text-sm text-gray-900 dark:border-gray-700 dark:bg-gray-900 dark:text-white">
            {previewSubject}
          </p>
        ) : (
          <p className="rounded-lg border border-dashed border-gray-300 px-3 py-2 text-sm text-gray-400 dark:border-gray-700 dark:text-gray-500">
            {t("crud.case_escalation.preview.subject_empty")}
          </p>
        )}
      </div>

      <div>
        <h5 className="mb-1 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.preview.body")}
        </h5>
        <div className="rounded-lg border border-gray-200 bg-white shadow-theme-xs dark:border-gray-700 dark:bg-gray-900">
          {hasBody ? (
            <RichTextPreview
              html={templateBody ?? ""}
              resolveToken={resolvePreviewToken}
              ariaLabel={t("crud.case_escalation.preview.body")}
            />
          ) : (
            <p className="px-4 py-3 text-sm text-gray-400 dark:text-gray-500">
              {noTemplateLabel}
            </p>
          )}
          <p className="border-t border-gray-100 px-4 py-2 text-xs text-gray-500 dark:border-gray-800 dark:text-gray-400">
            {t("crud.case_escalation.preview.hint")}
          </p>
        </div>
      </div>
    </div>
  );
};

export default EscalationLevelPreview;
