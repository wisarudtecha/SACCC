// The Escalation tab of Organization/System Settings.
//
// WHY THIS SECTION OWNS ITS SAVE: the page's single Save writes the whole `org.config.properties`
// document (map + assignment). These settings live under a different config-property key
// (`org.escalation.email.external`), so this section is registered `editable: false` - the
// page-level Save bar does not render for it, and the Save/Cancel pair below is the only one. A
// page-level Save that silently omitted this key would leave the admin believing they saved it.
//
// WHY THE DRAFT IS A PROP: switching tabs unmounts the section (the shell renders only the active
// one), so local state would be lost on every tab switch. The shell holds the draft and this
// component reports edits to it; a draft that matches the loaded record is reported as `null`, which
// keeps the page's unsaved-work indicator honest.
//
// THREE STATES ARE NOT THE SAME THING and each gets its own copy: `empty` (nothing stored yet -
// Save is how you create the key), `error` (the record could not be read - Save is refused, because
// writing defaults over a real configuration is worse than making the admin retry), and a rejected
// save (edits kept, banner shown with the server's own words).
import { useState } from "react";
import { CloseIcon } from "@/core/icons";
import Button from "@/core/components/ui/button/Button";
import Input from "@/core/components/form/input/InputField";
import Select from "@/core/components/form/Select";
import { ToastContainer } from "@/core/components/crud/ToastContainer";
import { useToast } from "@/core/hooks/useToast";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { EscalationEmailSettings } from "@/cms/types/escalationEmail";
import {
  ESCALATION_MAX_LIMIT_MAX,
  ESCALATION_MAX_LIMIT_MIN,
  validateEscalationEmailSettings,
} from "@/cms/utils/escalationEmailSettings";
import { FieldRow } from "../map/settingsControls";
import { useEscalationEmailSettings } from "./useEscalationEmailSettings";

/** Copy lives under this prefix; every key is pinned by `emailSettingsI18n.test.ts`. */
const COPY = "settings.escalation.email_external";

export interface EscalationEmailSectionProps {
  /** The draft the page shell holds, so a tab switch cannot discard it. `null` = not edited. */
  draft: EscalationEmailSettings | null;
  onDraftChange: (draft: EscalationEmailSettings | null) => void;
}

export function EscalationEmailSection({ draft, onDraftChange }: EscalationEmailSectionProps) {
  const { t } = useTranslation();
  const { loaded, loadState, loadError, isLoading, isSaving, save, reload } =
    useEscalationEmailSettings();
  const { toasts, addToast, removeToast } = useToast();

  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveFailedMessage, setSaveFailedMessage] = useState<string | null>(null);

  const current = draft ?? loaded;

  const applyPatch = (patch: Partial<EscalationEmailSettings>) => {
    const next = { ...current, ...patch };
    // Report "clean" as soon as the draft matches the stored record again, so the page stops
    // warning about unsaved work the admin has already reverted.
    onDraftChange(JSON.stringify(next) === JSON.stringify(loaded) ? null : next);
  };

  const isDirty = draft !== null;

  const handleSave = async () => {
    const nextErrors = validateEscalationEmailSettings(current);
    setErrors(nextErrors);
    // Nothing is sent for a value the form cannot accept: clamping it on the way out would store
    // something the admin did not ask for and give them no way to notice.
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const result = await save(current);
    if (result.ok) {
      setSaveFailedMessage(null);
      onDraftChange(null);
      addToast("success", `${COPY}.action.save.success`, 4000, true);
      return;
    }
    // Keep the admin's edits; show the persistent banner with the server's own words.
    setSaveFailedMessage(result.message ?? "");
  };

  const handleCancel = () => {
    onDraftChange(null);
    setErrors({});
    setSaveFailedMessage(null);
  };

  if (isLoading && loadState === "loading") {
    return (
      <div className="animate-pulse space-y-4">
        {[0, 1, 2].map((row) => (
          <div
            key={row}
            className="h-24 rounded-xl border border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-white/2"
          />
        ))}
      </div>
    );
  }

  const cannotSave = loadState === "error" || isSaving;

  return (
    <div className="flex flex-col gap-5">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {loadState === "error" && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-700 dark:bg-red-900/30 dark:text-red-100"
        >
          <div>
            <p className="font-semibold">{t(`${COPY}.banner.load_failed.title`)}</p>
            <p className="mt-0.5">{t(`${COPY}.banner.load_failed.body`)}</p>
            {loadError && <p className="mt-1 text-xs opacity-80">{loadError}</p>}
          </div>
          <button
            type="button"
            onClick={reload}
            className="shrink-0 rounded-lg border border-red-300 px-3 py-1 text-xs font-medium hover:bg-red-100 dark:border-red-600 dark:hover:bg-red-900/40"
          >
            {t(`${COPY}.banner.load_failed.retry`)}
          </button>
        </div>
      )}

      {loadState === "empty" && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-100">
          <p className="font-semibold">{t(`${COPY}.banner.not_configured.title`)}</p>
          <p className="mt-0.5">{t(`${COPY}.banner.not_configured.body`)}</p>
        </div>
      )}

      {saveFailedMessage !== null && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-800 dark:border-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-100"
        >
          <div>
            <p className="font-semibold">{t(`${COPY}.banner.not_saved.title`)}</p>
            <p className="mt-0.5">{t(`${COPY}.banner.not_saved.body`)}</p>
            {saveFailedMessage && <p className="mt-1 text-xs opacity-80">{saveFailedMessage}</p>}
          </div>
          <button
            type="button"
            aria-label={t(`${COPY}.banner.not_saved.dismiss`)}
            onClick={() => setSaveFailedMessage(null)}
            className="shrink-0 text-yellow-700 hover:text-yellow-900 dark:text-yellow-200"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      <div>
        <h3 className="text-base font-semibold text-gray-900 dark:text-white">
          {t(`${COPY}.title`)}
        </h3>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">{t(`${COPY}.help`)}</p>
      </div>

      <div className="flex flex-col gap-4 rounded-xl border border-gray-200 bg-white p-5 dark:border-gray-800 dark:bg-white/[0.03]">
        <FieldRow
          labelKey={`${COPY}.field.assign.label`}
          helpKey={`${COPY}.field.assign.help`}
        >
          <Select
            id="escalation-assign-mode"
            className="w-40"
            value={current.assign.mode}
            disabled={isSaving}
            onChange={(value) => applyPatch({ assign: { mode: value === "manual" ? "manual" : "auto" } })}
            options={[
              { value: "manual", label: t(`${COPY}.field.assign.manual`) },
              { value: "auto", label: t(`${COPY}.field.assign.auto`) },
            ]}
          />
        </FieldRow>

        <FieldRow
          labelKey={`${COPY}.field.max_limit.label`}
          helpKey={`${COPY}.field.max_limit.help`}
          errorKey={errors.maxLimit}
        >
          <Input
            id="escalation-max-limit"
            type="number"
            className="w-40"
            min={String(ESCALATION_MAX_LIMIT_MIN)}
            max={String(ESCALATION_MAX_LIMIT_MAX)}
            step={1}
            disabled={isSaving}
            error={Boolean(errors.maxLimit)}
            value={String(current.maxLimit)}
            onChange={(event) => {
              // The typed value is kept AS TYPED (no clamping here): validation is what refuses a
              // number outside the range, so the admin sees the error instead of a value silently
              // rewritten under their cursor. `readMaxLimit`'s clamp belongs to the decode path,
              // where the alternative is an unusable control.
              const next = event.target.value.trim();
              const numeric = Number(next);
              applyPatch({
                maxLimit: next !== "" && Number.isFinite(numeric) ? numeric : current.maxLimit,
              });
            }}
          />
        </FieldRow>
      </div>

      <div className="flex items-center justify-end gap-3 border-t border-gray-200 pt-4 dark:border-gray-800">
        <Button variant="outline" onClick={handleCancel} disabled={!isDirty || isSaving}>
          {t("settings.actions.cancel")}
        </Button>
        <Button variant="primary" onClick={handleSave} disabled={cannotSave}>
          {isSaving ? t("settings.actions.saving") : t("settings.actions.save")}
        </Button>
      </div>
    </div>
  );
}

export default EscalationEmailSection;
