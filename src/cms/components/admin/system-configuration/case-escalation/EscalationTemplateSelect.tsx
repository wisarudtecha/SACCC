// src/cms/case-escalation/components/EscalationTemplateSelect.tsx
/**
 * The Email Template picker for one Level.
 *
 * Presentational on purpose: the screen performs ONE
 * `useGetMessageTemplatesQuery` and passes the rows down, so ten Levels still cost
 * one request and a re-render cannot trigger another.
 *
 * SEARCHABLE, because the list is long: it uses the shared `CustomizableSelect` (the
 * same control the Store form's Location levels use) rather than the native `Select`,
 * which cannot be typed into.
 *
 * What it stores is the template's real id, sent as `msgId`. The template's BODY is
 * never touched here - that belongs to Email Template Management, and duplicating its
 * CRUD is out of scope.
 *
 * The selection rules and why they read the way they do:
 *   - An ACTIVE template can be picked. An inactive one is not offered, so it cannot
 *     be chosen as a new selection.
 *   - The SAME template may be used by several Levels. Nothing here enforces
 *     uniqueness, and it must not.
 *   - An existing reference is NEVER silently cleared. When the current `msgId` is not
 *     among the active rows - it was deactivated, deleted, or it simply sits beyond the
 *     fetched page - it is offered as its own option, labelled. Without that, opening a
 *     saved configuration would show "none selected" and the next Save would wipe the
 *     reference.
 *
 * API LIMITATION (documented, not papered over): `GetMessageTemplateLists` is
 * paginated and has no "all" or "active only" contract, so this picker cannot claim to
 * list every template. The screen asks for a page and offers "load more" while the
 * server reports more rows; the field says how much of the list is on screen.
 */
import React, { useMemo } from "react";
import CustomizableSelect from "@/core/components/form/CustomizableSelect";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { MessageTemplate } from "@/core/types/messageTemplate";

export interface EscalationTemplateSelectProps {
  id: string;
  /** Rendered above the control. Omit when the caller supplies its own label. */
  label?: string;
  /** The selected template's id, or `null` when none is chosen. */
  value: string | null;
  onChange: (msgId: string | null) => void;
  templates: MessageTemplate[];
  isLoading: boolean;
  isError: boolean;
  /** `totalRecords` from the list envelope, for the incompleteness note. */
  totalRecords: number;
  disabled?: boolean;
  hasError?: boolean;
  /** `{{key}}` substitution for the Option body live preview. */
  resolvePreviewToken?: (key: string) => string;
  /** Hide the selected-option preview when the caller renders its own. */
  hideSelectedPreview?: boolean;
}

const EscalationTemplateSelect: React.FC<EscalationTemplateSelectProps> = ({
  id,
  label,
  value,
  onChange,
  templates,
  isLoading,
  isError,
  totalRecords,
  disabled = false,
  hasError = false,
  resolvePreviewToken,
  hideSelectedPreview = false
}) => {
  const { t } = useTranslation();

  /**
   * The options, memoised.
   *
   * `CustomizableSelect` writes state from an effect keyed on its `options` prop, so a
   * fresh array on every render is a render loop rather than wasted work - see the note
   * in `StoreSearchSelect`.
   */
  const options = useMemo(() => {
    const active = templates
      .filter(template => template.active)
      .map(template => ({ value: template.id, label: template.name, body: template.body }));

    if (!value) {
      return active;
    }

    if (active.some(option => option.value === value)) {
      return active;
    }

    // The stored reference that is not selectable right now. It is offered (and
    // labelled) so it displays and survives, instead of looking like "none".
    const known = templates.find(template => template.id === value);
    return [
      {
        value,
        label: known
          ? t("crud.case_escalation.field.template.inactive_option", { name: known.name })
          : t("crud.case_escalation.field.template.unknown", { id: value }),
        body: known?.body
      },
      ...active
    ];
  }, [templates, t, value]);

  const isIncomplete = totalRecords > templates.length;
  const hintId = `${id}-hint`;

  return (
    <div className="flex flex-col gap-1">
      {label && (
        <label htmlFor={id} className="text-sm font-medium text-gray-700 dark:text-gray-200">
          {label}
        </label>
      )}

      <CustomizableSelect
        id={id}
        multiple={false}
        disabled={disabled || isLoading}
        // Inside the form modal: an `absolute` list would be clipped by the modal's scroll
        // box, and an `inline` one RESIZES the dialog while it is open. "fixed" is an
        // overlay at measured viewport coordinates, so it does neither.
        placement="fixed"
        options={options}
        value={value ?? ""}
        hasError={hasError}
        resolvePreviewToken={resolvePreviewToken}
        hideSelectedPreview={hideSelectedPreview}
        onChange={next => {
          const chosen = typeof next === "string" ? next : next[0] ?? "";
          onChange(chosen === "" ? null : chosen);
        }}
        placeholder={
          isLoading
            ? t("crud.case_escalation.field.template.loading")
            : t("crud.case_escalation.field.template.placeholder")
        }
      />

      {isError ? (
        <p role="alert" className="text-xs text-error-500">
          {t("crud.case_escalation.field.template.error")}
        </p>
      ) : (
        <p id={hintId} className="text-xs text-gray-500 dark:text-gray-400">
          {isIncomplete
            ? t("crud.case_escalation.field.template.partial", {
                shown: String(templates.length),
                total: String(totalRecords)
              })
            : t("crud.case_escalation.field.template.hint")}
        </p>
      )}
    </div>
  );
};

export default EscalationTemplateSelect;
