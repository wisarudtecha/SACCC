// The SMTP fields, as a presentational block.
//
// WHY PRESENTATIONAL: the section above it owns the draft, the validation result and the Save, so
// this component has no state of its own except the port's raw text — the one value that cannot
// live as a number while it is being typed (an empty field is not `0`, and `Number("")` is `0`,
// which would silently become the submission port). Every other control is fully controlled by
// `value`.
//
// NO FIELD HERE IS OPTIONAL-LOOKING: an unlabelled control, an unsized checkbox and a password
// input seeded from the record are all accessibility or credential-leak defects, so the labels,
// `aria-describedby` wiring and the write-only password are asserted in `SmtpFieldset.test.tsx`.
import { useEffect, useState } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { EmailIntegrationSettings } from "@/core/types/emailIntegration";
import { EMAIL_PORT_MAX, EMAIL_PORT_MIN } from "@/core/utils/emailIntegration";

/** Shared control styling — matches the escalation-rule card so System Configuration reads as one area. */
const CONTROL_CLASSES =
  "mt-1 w-full rounded-md border border-gray-300 bg-white px-3 py-2 text-sm text-gray-900 shadow-sm focus:border-brand-500 focus:ring-1 focus:ring-brand-500 disabled:cursor-not-allowed disabled:opacity-50 dark:border-gray-600 dark:bg-gray-800 dark:text-white";

const LABEL_CLASSES = "block text-xs font-medium text-gray-700 dark:text-gray-300";

const HELP_CLASSES = "mt-1 text-xs text-gray-500 dark:text-gray-400";

const ERROR_CLASSES = "mt-1 text-xs text-red-600 dark:text-red-400";

export interface SmtpFieldsetProps {
  value: EmailIntegrationSettings;
  /** Field errors as `{ fieldName: i18nKey }` — the shape every settings section speaks. */
  errors: Record<string, string>;
  /** True while the section's Save is in flight — inputs stay frozen. */
  disabled?: boolean;
  /** The new password the admin is typing. Never seeded from `value`. */
  typedPassword: string;
  onChange: (patch: Partial<EmailIntegrationSettings>) => void;
  onPasswordChange: (password: string) => void;
}

export function SmtpFieldset({
  value,
  errors,
  disabled = false,
  typedPassword,
  onChange,
  onPasswordChange,
}: SmtpFieldsetProps) {
  const { t } = useTranslation();

  // The port is edited as text so the field can be emptied, and committed on blur: mid-keystroke
  // validation would fight every deletion, and committing `""` as a number would send 0.
  const [portText, setPortText] = useState(String(value.port));

  useEffect(() => {
    setPortText(String(value.port));
  }, [value.port]);

  // IMAP port is nullable: an empty field means "not configured" (`null`), never `0`.
  const [imapPortText, setImapPortText] = useState(
    value.imapPort === null ? "" : String(value.imapPort)
  );

  useEffect(() => {
    setImapPortText(value.imapPort === null ? "" : String(value.imapPort));
  }, [value.imapPort]);

  const commitPort = () => {
    const parsed = Number(portText.trim());
    if (portText.trim() === "" || !Number.isFinite(parsed)) {
      setPortText(String(value.port));
      return;
    }
    const clamped = Math.min(EMAIL_PORT_MAX, Math.max(EMAIL_PORT_MIN, Math.trunc(parsed)));
    setPortText(String(clamped));
    if (clamped !== value.port) {
      onChange({ port: clamped });
    }
  };

  const commitImapPort = () => {
    const trimmed = imapPortText.trim();
    if (trimmed === "") {
      setImapPortText("");
      if (value.imapPort !== null) {
        onChange({ imapPort: null });
      }
      return;
    }

    const parsed = Number(trimmed);
    if (!Number.isFinite(parsed)) {
      setImapPortText(value.imapPort === null ? "" : String(value.imapPort));
      return;
    }

    const clamped = Math.min(EMAIL_PORT_MAX, Math.max(EMAIL_PORT_MIN, Math.trunc(parsed)));
    setImapPortText(String(clamped));
    if (clamped !== value.imapPort) {
      onChange({ imapPort: clamped });
    }
  };

  // `password` is not a field of the stored record (the server never returns one) but it is a
  // validated input, so the lookup takes a plain path rather than a key of `EmailIntegrationSettings`.
  const fieldError = (field: string): string | undefined => {
    const key = errors[field];
    return key ? t(key) : undefined;
  };

  return (
    <div className="flex flex-col gap-5">
      <div className="grid grid-cols-1 gap-4 sm:grid-cols-3">
        <div>
          <label htmlFor="email-provider" className={LABEL_CLASSES}>
            {t("settings.email.field.provider.label")}
          </label>
          <select
            id="email-provider"
            value={value.provider}
            disabled={disabled}
            aria-describedby="email-provider-help"
            onChange={event => onChange({ provider: event.target.value })}
            className={CONTROL_CLASSES}
          >
            {/* A persisted provider outside the offered list still renders truthfully, so saving
                an unrelated field cannot silently rewrite it. */}
            {value.provider !== "smtp" && <option value={value.provider}>{value.provider}</option>}
            <option value="smtp">{t("settings.email.provider.smtp")}</option>
          </select>
          <p id="email-provider-help" className={HELP_CLASSES}>
            {t("settings.email.field.provider.help")}
          </p>
        </div>

        <div>
          <label htmlFor="email-port" className={LABEL_CLASSES}>
            {t("settings.email.field.port.label")}
          </label>
          <input
            id="email-port"
            type="number"
            inputMode="numeric"
            min={EMAIL_PORT_MIN}
            max={EMAIL_PORT_MAX}
            value={portText}
            disabled={disabled}
            aria-describedby="email-port-help"
            aria-invalid={fieldError("port") ? true : undefined}
            onChange={event => setPortText(event.target.value)}
            onBlur={commitPort}
            className={CONTROL_CLASSES}
          />
          <p id="email-port-help" className={HELP_CLASSES}>
            {fieldError("port") ? (
              <span className={ERROR_CLASSES}>{fieldError("port")}</span>
            ) : (
              t("settings.email.field.port.help")
            )}
          </p>
        </div>

        <div className="flex flex-col justify-center gap-1 sm:pt-5">
          <label htmlFor="email-secure" className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
            <input
              id="email-secure"
              type="checkbox"
              checked={value.secure}
              disabled={disabled}
              aria-describedby="email-secure-help"
              onChange={event => onChange({ secure: event.target.checked })}
              className="h-4 w-4 rounded border-gray-300 accent-brand-500 dark:border-gray-600"
            />
            {t("settings.email.field.secure.label")}
          </label>
          <p id="email-secure-help" className={HELP_CLASSES}>
            {t("settings.email.field.secure.help")}
          </p>
        </div>
      </div>

      <div>
        <label htmlFor="email-host" className={LABEL_CLASSES}>
          {t("settings.email.field.host.label")}
        </label>
        <input
          id="email-host"
          type="text"
          value={value.host}
          disabled={disabled}
          placeholder={t("settings.email.field.host.placeholder")}
          aria-describedby="email-host-help"
          aria-invalid={fieldError("host") ? true : undefined}
          onChange={event => onChange({ host: event.target.value })}
          className={CONTROL_CLASSES}
        />
        <p id="email-host-help" className={HELP_CLASSES}>
          {fieldError("host") ? (
            <span className={ERROR_CLASSES}>{fieldError("host")}</span>
          ) : (
            t("settings.email.field.host.help")
          )}
        </p>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="email-username" className={LABEL_CLASSES}>
            {t("settings.email.field.username.label")}
          </label>
          <input
            id="email-username"
            type="text"
            autoComplete="off"
            value={value.username}
            disabled={disabled}
            aria-describedby="email-username-help"
            aria-invalid={fieldError("username") ? true : undefined}
            onChange={event => onChange({ username: event.target.value })}
            className={CONTROL_CLASSES}
          />
          <p id="email-username-help" className={HELP_CLASSES}>
            {fieldError("username") ? (
              <span className={ERROR_CLASSES}>{fieldError("username")}</span>
            ) : (
              t("settings.email.field.username.help")
            )}
          </p>
        </div>

        <div>
          <label htmlFor="email-password" className={LABEL_CLASSES}>
            {t("settings.email.field.password.label")}
          </label>
          {/* WRITE-ONLY, AND REQUIRED ON EVERY SAVE. The server never returns the stored password
              and refuses a write that omits it (`String!`), so there is no "keep the current one"
              state to offer — the admin retypes it. */}
          <input
            id="email-password"
            type="password"
            autoComplete="new-password"
            value={typedPassword}
            disabled={disabled}
            placeholder={t("settings.email.field.password.placeholder")}
            aria-describedby="email-password-help"
            aria-invalid={fieldError("password") ? true : undefined}
            onChange={event => onPasswordChange(event.target.value)}
            className={CONTROL_CLASSES}
          />
          <p id="email-password-help" className={HELP_CLASSES}>
            {fieldError("password") ? (
              <span className={ERROR_CLASSES}>{fieldError("password")}</span>
            ) : (
              t("settings.email.field.password.help")
            )}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div>
          <label htmlFor="email-from-email" className={LABEL_CLASSES}>
            {t("settings.email.field.from_email.label")}
          </label>
          <input
            id="email-from-email"
            type="email"
            value={value.fromEmail}
            disabled={disabled}
            aria-describedby="email-from-email-help"
            aria-invalid={fieldError("fromEmail") ? true : undefined}
            onChange={event => onChange({ fromEmail: event.target.value })}
            className={CONTROL_CLASSES}
          />
          <p id="email-from-email-help" className={HELP_CLASSES}>
            {fieldError("fromEmail") ? (
              <span className={ERROR_CLASSES}>{fieldError("fromEmail")}</span>
            ) : (
              t("settings.email.field.from_email.help")
            )}
          </p>
        </div>

        <div>
          <label htmlFor="email-from-name" className={LABEL_CLASSES}>
            {t("settings.email.field.from_name.label")}
          </label>
          <input
            id="email-from-name"
            type="text"
            value={value.fromName}
            disabled={disabled}
            aria-describedby="email-from-name-help"
            aria-invalid={fieldError("fromName") ? true : undefined}
            onChange={event => onChange({ fromName: event.target.value })}
            className={CONTROL_CLASSES}
          />
          <p id="email-from-name-help" className={HELP_CLASSES}>
            {fieldError("fromName") ? (
              <span className={ERROR_CLASSES}>{fieldError("fromName")}</span>
            ) : (
              t("settings.email.field.from_name.help")
            )}
          </p>
        </div>
      </div>

      <div>
        {/* The help text sits OUTSIDE the <label> so the control's accessible name is the label
            alone. Nested, the whole sentence becomes part of the name. */}
        <label htmlFor="email-active" className="flex cursor-pointer items-center gap-2 text-sm text-gray-700 dark:text-gray-300">
          <input
            id="email-active"
            type="checkbox"
            checked={value.active}
            disabled={disabled}
            aria-describedby="email-active-help"
            onChange={event => onChange({ active: event.target.checked })}
            className="h-4 w-4 rounded border-gray-300 accent-brand-500 dark:border-gray-600"
          />
          <span className="font-medium">{t("settings.email.field.active.label")}</span>
        </label>
        <p id="email-active-help" className={HELP_CLASSES}>
          {t("settings.email.field.active.help")}
        </p>
      </div>

      <div className="border-t border-gray-200 pt-5 dark:border-gray-800">
        <h4 className="text-sm font-semibold text-gray-900 dark:text-white">
          {t("settings.email.group.imap.title")}
        </h4>
        <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
          {t("settings.email.group.imap.help")}
        </p>

        <div className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-2">
          <div>
            <label htmlFor="email-imap-host" className={LABEL_CLASSES}>
              {t("settings.email.field.imap_host.label")}
            </label>
            <input
              id="email-imap-host"
              type="text"
              value={value.imapHost}
              disabled={disabled}
              placeholder={t("settings.email.field.imap_host.placeholder")}
              aria-describedby="email-imap-host-help"
              aria-invalid={fieldError("imapHost") ? true : undefined}
              onChange={event => onChange({ imapHost: event.target.value })}
              className={CONTROL_CLASSES}
            />
            <p id="email-imap-host-help" className={HELP_CLASSES}>
              {fieldError("imapHost") ? (
                <span className={ERROR_CLASSES}>{fieldError("imapHost")}</span>
              ) : (
                t("settings.email.field.imap_host.help")
              )}
            </p>
          </div>

          <div>
            <label htmlFor="email-imap-port" className={LABEL_CLASSES}>
              {t("settings.email.field.imap_port.label")}
            </label>
            <input
              id="email-imap-port"
              type="number"
              inputMode="numeric"
              min={EMAIL_PORT_MIN}
              max={EMAIL_PORT_MAX}
              value={imapPortText}
              disabled={disabled}
              aria-describedby="email-imap-port-help"
              aria-invalid={fieldError("imapPort") ? true : undefined}
              onChange={event => setImapPortText(event.target.value)}
              onBlur={commitImapPort}
              className={CONTROL_CLASSES}
            />
            <p id="email-imap-port-help" className={HELP_CLASSES}>
              {fieldError("imapPort") ? (
                <span className={ERROR_CLASSES}>{fieldError("imapPort")}</span>
              ) : (
                t("settings.email.field.imap_port.help")
              )}
            </p>
          </div>
        </div>
      </div>
    </div>
  );
}

export default SmtpFieldset;
