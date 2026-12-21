// The Email (SMTP) integration tab of Organization/System Settings.
//
// WHY THIS SECTION OWNS ITS SAVE: the page's single Save writes the whole `org.config.properties`
// document (map + assignment). Mail credentials live at a different endpoint
// (`/organization/integrations/email`), so this section is registered `editable: false` — the
// page-level Save bar does not render for it, and the Save/Cancel pair below is the only one.
//
// WHY THE DRAFT IS A PROP: switching tabs unmounts the section (the shell renders only the active
// one). Local state would be lost on every tab switch, which for a half-typed SMTP password is
// silent data loss — so the shell holds the draft and this component reports edits to it. A draft
// that matches the loaded record is reported as `null`, which keeps the page's "unsaved" indicator
// honest.
//
// THREE STATES ARE NOT THE SAME THING and each gets its own copy: `empty` (nothing configured
// yet — Save is how you start), `error` (the record could not be read — Save is refused, because
// writing defaults over a real configuration is worse than making the admin retry), and a
// rejected save (edits kept, banner shown).
import { useEffect, useRef, useState } from "react";
import { CloseIcon } from "@/core/icons";
import Button from "@/core/components/ui/button/Button";
import { ToastContainer } from "@/core/components/crud/ToastContainer";
import { useToast } from "@/core/hooks/useToast";
import { useTranslation } from "@/core/hooks/useTranslation";
import type {
  EmailIntegrationProbeResult,
  EmailIntegrationSettings,
  EmailIntegrationTestResult,
} from "@/core/types/emailIntegration";
import { validateEmailIntegration } from "@/core/utils/emailIntegration";
import { SmtpFieldset } from "./SmtpFieldset";
import { useEmailIntegration } from "./useEmailIntegration";

export interface EmailIntegrationSectionProps {
  /** The draft the page shell holds, so a tab switch cannot discard it. `null` = not edited. */
  draft: EmailIntegrationSettings | null;
  onDraftChange: (draft: EmailIntegrationSettings | null) => void;
}

export function EmailIntegrationSection({ draft, onDraftChange }: EmailIntegrationSectionProps) {
  const { t } = useTranslation();
  const { loaded, loadState, loadError, isLoading, isSaving, isTesting, save, test, reload } =
    useEmailIntegration();
  const { toasts, addToast, removeToast } = useToast();

  // The password is the one value that never enters the draft: it is not part of the record, and
  // holding it in a shape that is compared against `loaded` would make the dirty flag lie.
  const [typedPassword, setTypedPassword] = useState("");
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saveFailedMessage, setSaveFailedMessage] = useState<string | null>(null);
  const [testResult, setTestResult] = useState<EmailIntegrationTestResult | null>(null);
  const resultRef = useRef<HTMLDivElement>(null);

  // The result panel sits below the fields, so on a long/short viewport it can appear just out of
  // sight. Bring it into view whenever a fresh result arrives.
  useEffect(() => {
    if (!testResult) {
      return;
    }
    resultRef.current?.scrollIntoView?.({ behavior: "smooth", block: "nearest" });
  }, [testResult]);

  const current = draft ?? loaded;

  const applyPatch = (patch: Partial<EmailIntegrationSettings>) => {
    const next = { ...current, ...patch };
    // Report "clean" as soon as the draft matches the stored record again, so the page does not
    // keep warning about unsaved work the admin has already undone.
    setTestResult(null);
    onDraftChange(JSON.stringify(next) === JSON.stringify(loaded) ? null : next);
  };

  const handlePasswordChange = (password: string) => {
    setTypedPassword(password);
    // A result belongs to the draft it was produced from; editing the form invalidates it.
    setTestResult(null);
  };

  const isDirty = draft !== null || typedPassword.trim() !== "";

  const handleSave = async () => {
    // The password travels separately: it is not part of the stored record, and the server
    // requires one on every write (`String!`), so it is validated like any other required input.
    const nextErrors = validateEmailIntegration(current, typedPassword);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const result = await save(current, typedPassword);
    if (result.ok) {
      setTypedPassword("");
      setSaveFailedMessage(null);
      setTestResult(null);
      onDraftChange(null);
      addToast("success", "settings.email.action.save.success", 4000, true);
      return;
    }
    // Keep the admin's edits; show the persistent banner with the server's own words.
    setSaveFailedMessage(result.message ?? "");
  };

  const handleTest = async () => {
    const nextErrors = validateEmailIntegration(current, typedPassword);
    setErrors(nextErrors);
    if (Object.keys(nextErrors).length > 0) {
      return;
    }

    const result = await test(current, typedPassword);
    setTestResult(result);
    if (result.ok) {
      addToast("success", "settings.email.action.test.success", 4000, true);
    }
  };

  const handleCancel = () => {
    onDraftChange(null);
    setTypedPassword("");
    setErrors({});
    setSaveFailedMessage(null);
    setTestResult(null);
  };

  /** One probe line, mirroring the response's `{ ok, latencyMs, error, messageCount }` shape. */
  const testProbeRow = (labelKey: string, probe: EmailIntegrationProbeResult | null) => {
    if (!probe) {
      return null;
    }

    return (
      <li key={labelKey}>
        <span className="font-medium">{t(labelKey)}</span>
        {" · "}
        <span>
          {probe.ok
            ? t("settings.email.action.test.probe_passed")
            : t("settings.email.action.test.probe_failed")}
        </span>
        {typeof probe.latencyMs === "number" && (
          <span> · {t("settings.email.action.test.latency", { latencyMs: probe.latencyMs })}</span>
        )}
        {typeof probe.messageCount === "number" && (
          <span>
            {" "}
            · {t("settings.email.action.test.message_count", { count: probe.messageCount })}
          </span>
        )}
        {probe.error && <p className="mt-0.5 text-xs opacity-80">{probe.error}</p>}
      </li>
    );
  };

  if (isLoading && loadState === "loading") {
    return (
      <div className="animate-pulse space-y-4">
        {[0, 1, 2].map(row => (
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
            <p className="font-semibold">{t("settings.email.banner.load_failed.title")}</p>
            <p className="mt-0.5">{t("settings.email.banner.load_failed.body")}</p>
            {loadError && <p className="mt-1 text-xs opacity-80">{loadError}</p>}
          </div>
          <button
            type="button"
            onClick={reload}
            className="shrink-0 rounded-lg border border-red-300 px-3 py-1 text-xs font-medium hover:bg-red-100 dark:border-red-600 dark:hover:bg-red-900/40"
          >
            {t("settings.email.banner.load_failed.retry")}
          </button>
        </div>
      )}

      {loadState === "empty" && (
        <div className="rounded-lg border border-blue-200 bg-blue-50 p-4 text-sm text-blue-800 dark:border-blue-700 dark:bg-blue-900/30 dark:text-blue-100">
          <p className="font-semibold">{t("settings.email.banner.not_configured.title")}</p>
          <p className="mt-0.5">{t("settings.email.banner.not_configured.body")}</p>
        </div>
      )}

      {saveFailedMessage !== null && (
        <div
          role="alert"
          className="flex items-start justify-between gap-3 rounded-lg border border-yellow-300 bg-yellow-50 p-4 text-sm text-yellow-800 dark:border-yellow-700 dark:bg-yellow-900/30 dark:text-yellow-100"
        >
          <div>
            <p className="font-semibold">{t("settings.email.banner.not_saved.title")}</p>
            <p className="mt-0.5">{t("settings.email.banner.not_saved.body")}</p>
            {saveFailedMessage && <p className="mt-1 text-xs opacity-80">{saveFailedMessage}</p>}
          </div>
          <button
            type="button"
            aria-label={t("settings.email.banner.not_saved.dismiss")}
            onClick={() => setSaveFailedMessage(null)}
            className="shrink-0 text-yellow-700 hover:text-yellow-900 dark:text-yellow-200"
          >
            <CloseIcon className="h-4 w-4" />
          </button>
        </div>
      )}

      <div>
        <h3 className="text-base font-semibold text-gray-900 dark:text-white">
          {t("settings.email.group.title")}
        </h3>
        <p className="mt-1 text-sm text-gray-500 dark:text-gray-400">
          {t("settings.email.group.help")}
        </p>
      </div>

      <SmtpFieldset
        value={current}
        errors={errors}
        disabled={isSaving || isTesting}
        typedPassword={typedPassword}
        onChange={applyPatch}
        onPasswordChange={handlePasswordChange}
      />

      {testResult && (
        <div
          ref={resultRef}
          role={testResult.ok ? "status" : "alert"}
          className={
            testResult.ok
              ? "rounded-lg border border-green-300 bg-green-50 p-4 text-sm text-green-800 dark:border-green-700 dark:bg-green-900/30 dark:text-green-100"
              : "rounded-lg border border-red-300 bg-red-50 p-4 text-sm text-red-800 dark:border-red-700 dark:bg-red-900/30 dark:text-red-100"
          }
        >
          <p className="font-semibold">
            {testResult.ok
              ? t("settings.email.action.test.success")
              : t("settings.email.action.test.failed")}
          </p>
          {(testResult.smtp || testResult.imap) && (
            <ul className="mt-1 text-xs">
              {testProbeRow("settings.email.action.test.smtp_label", testResult.smtp)}
              {testProbeRow("settings.email.action.test.imap_label", testResult.imap)}
            </ul>
          )}
          {!testResult.ok && !testResult.smtp && !testResult.imap && testResult.message && (
            <p className="mt-0.5 text-xs opacity-80">{testResult.message}</p>
          )}
        </div>
      )}

      <div className="flex items-center justify-end gap-3 border-t border-gray-200 pt-4 dark:border-gray-800">
        <Button variant="outline" onClick={handleTest} disabled={cannotSave || isTesting}>
          {isTesting
            ? t("settings.email.action.test.testing")
            : t("settings.email.action.test.label")}
        </Button>
        <Button variant="outline" onClick={handleCancel} disabled={!isDirty || isSaving || isTesting}>
          {t("settings.actions.cancel")}
        </Button>
        <Button variant="primary" onClick={handleSave} disabled={cannotSave || isTesting}>
          {isSaving ? t("settings.actions.saving") : t("settings.actions.save")}
        </Button>
      </div>
    </div>
  );
}

export default EmailIntegrationSection;
