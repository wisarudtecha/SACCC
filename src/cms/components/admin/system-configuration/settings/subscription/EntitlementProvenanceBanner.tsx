// Says WHERE the entitlement set came from and, when it could not be read, WHY.
//
// The Subscription & Entitlements page is read-only (Provisioning owns the data), so
// this banner is the only place a tenant administrator can tell the three very
// different situations apart:
//
//   provisioned      a real document was read     → show "updated" + refresh
//   not provisioned  the key does not exist yet   → the BASIC package applies
//   invalid / error  we could not read it         → paid features are locked
//
// Without it, all three look identical on screen (an Essential-looking package), and
// a broken provisioning pipeline would be indistinguishable from a tenant that
// simply bought the small package.
import { AlertTriangle, Info, RefreshCw, ShieldCheck } from "lucide-react";
import { useEntitlements } from "@/core/hooks/useEntitlements";
import { useTranslation } from "@/core/hooks/useTranslation";

type BannerTone = "neutral" | "warning" | "danger";

interface BannerContent {
  tone: BannerTone;
  title: string;
  message?: string;
  /** Technical detail (server wording, document issues). Shown small, capped. */
  details: string[];
  /** Rendered to the right of the title, e.g. "Updated 27/11/2026". */
  meta?: string;
}

const TONE_CLASSES: Record<BannerTone, string> = {
  neutral:
    "border-gray-200 bg-gray-50 dark:border-gray-800 dark:bg-white/[0.02]",
  warning:
    "border-amber-200 bg-amber-50 dark:border-amber-500/30 dark:bg-amber-500/10",
  danger: "border-red-200 bg-red-50 dark:border-red-500/30 dark:bg-red-500/10",
};

const TONE_TEXT_CLASSES: Record<BannerTone, string> = {
  neutral: "text-gray-700 dark:text-gray-200",
  warning: "text-amber-800 dark:text-amber-300",
  danger: "text-red-800 dark:text-red-300",
};

const MAX_DETAILS = 5;

interface EntitlementProvenanceBannerProps {
  onRefresh: () => void;
}

export function EntitlementProvenanceBanner({
  onRefresh,
}: EntitlementProvenanceBannerProps) {
  const { t } = useTranslation();
  const {
    status,
    source,
    isLoading,
    issues,
    error,
    documentVersion,
    updatedAt,
  } = useEntitlements();

  const formatTimestamp = (iso: string | null): string | undefined => {
    if (!iso) return undefined;
    const date = new Date(iso);
    return Number.isNaN(date.getTime()) ? undefined : date.toLocaleString();
  };

  const content = ((): BannerContent | null => {
    if (status === "idle" || status === "loading") {
      return null;
    }
    if (status === "error") {
      return {
        tone: "danger",
        title: t("entitlement.subscription.provenance_state_error"),
        details: error ? [error] : [],
      };
    }
    if (status === "invalid") {
      return {
        tone: "danger",
        title:
          documentVersion !== null
            ? t("entitlement.subscription.provenance_state_invalid", {
                version: documentVersion,
              })
            : t("entitlement.subscription.provenance_state_invalid_unknown_version"),
        details: issues,
      };
    }
    if (status === "not_provisioned") {
      return {
        tone: "warning",
        title: t("entitlement.subscription.provenance_source_fallback"),
        message: t("entitlement.subscription.provenance_state_not_provisioned"),
        details: issues,
      };
    }
    if (source === "fixture") {
      return {
        tone: "warning",
        title: t("entitlement.subscription.provenance_source_fixture"),
        details: issues,
      };
    }
    return {
      tone: "neutral",
      title: t("entitlement.subscription.provenance_source_api"),
      details: issues,
      meta: formatTimestamp(updatedAt),
    };
  })();

  if (!content) {
    return null;
  }

  const Icon =
    content.tone === "danger"
      ? AlertTriangle
      : content.tone === "warning"
        ? Info
        : ShieldCheck;

  return (
    <div
      className={`rounded-xl border p-4 ${TONE_CLASSES[content.tone]}`}
      role={content.tone === "danger" ? "alert" : "status"}
    >
      <div className="flex items-start gap-3">
        <Icon
          className={`mt-0.5 h-4 w-4 shrink-0 ${TONE_TEXT_CLASSES[content.tone]}`}
          aria-hidden="true"
        />
        <div className="min-w-0 flex-1">
          <p className={`text-sm font-medium ${TONE_TEXT_CLASSES[content.tone]}`}>
            {content.title}
          </p>
          {content.message && (
            <p className="mt-1 text-sm text-gray-600 dark:text-gray-300">
              {content.message}
            </p>
          )}
          {content.meta && (
            <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
              {t("entitlement.subscription.provenance_updated_at")}: {content.meta}
            </p>
          )}
          {content.details.length > 0 && (
            <ul className="mt-2 list-inside list-disc space-y-0.5 text-xs text-gray-500 dark:text-gray-400">
              {content.details.slice(0, MAX_DETAILS).map((detail) => (
                <li key={detail}>{detail}</li>
              ))}
            </ul>
          )}
        </div>
        <button
          type="button"
          onClick={onRefresh}
          disabled={isLoading}
          className="inline-flex shrink-0 items-center gap-1.5 rounded-lg border border-gray-300 bg-white px-2.5 py-1.5 text-xs font-medium text-gray-700 hover:bg-gray-50 disabled:cursor-not-allowed disabled:opacity-60 dark:border-gray-700 dark:bg-gray-900 dark:text-gray-200 dark:hover:bg-white/[0.06]"
        >
          <RefreshCw
            className={`h-3.5 w-3.5 ${isLoading ? "animate-spin" : ""}`}
            aria-hidden="true"
          />
          {t("entitlement.subscription.provenance_refresh")}
        </button>
      </div>
    </div>
  );
}
