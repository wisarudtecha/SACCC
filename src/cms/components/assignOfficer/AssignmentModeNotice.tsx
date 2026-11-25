// One line explaining the org's assignment-mode choice for a case sub-type, shown where
// work is handed out (Plan 2, decisions A2/A5 of
// docs/ORG-SETTINGS-Assignment-Target-Plan-2-Application.md).
//
// PURPOSELY DUMB: no hook, no state, no fetching. The surfaces that own the case
// (`singleAssignOfficer`, `CaseDetailView`) resolve the choice and pass it in, so this
// component can be rendered anywhere and tested on its own.
//
// It stays SILENT for an unconfigured (or unknown) sub-type. A tenant that never
// touched the setting would otherwise see a notice on every case, which reads as a
// warning about the case rather than a statement about the org's configuration.
//
// NOTHING HERE BLOCKS AN ACTION (decision A2/T6): the routing engine is not live, so
// manual assignment is still the only working path. When the org has staged the
// sub-type as automatic, the line says so and warns that assigning by hand overrides
// it - it does not disable the button.
import { Bot, User } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { AssignmentModeChoice } from "@/core/types/organization";

const KEY_PREFIX = "case.assign_officer_modal.assignment_mode";

function lineKeyFor(choice: AssignmentModeChoice): string {
  if (choice.target === "pic") {
    return choice.mode === "auto" ? `${KEY_PREFIX}.pic_auto` : `${KEY_PREFIX}.pic_manual`;
  }
  return choice.mode === "auto"
    ? `${KEY_PREFIX}.assignment_auto`
    : `${KEY_PREFIX}.assignment_manual`;
}

interface AssignmentModeNoticeProps {
  /** null = not configured for this sub-type, or the sub-type id was unknown. */
  choice: AssignmentModeChoice | null;
  /** True when the CASE reports it was assigned by the system (not a guess). */
  appliedBySystem?: boolean;
}

export function AssignmentModeNotice({ choice, appliedBySystem = false }: AssignmentModeNoticeProps) {
  const { t } = useTranslation();

  if (!choice) {
    return null;
  }

  const isAutomatic = choice.mode === "auto";
  const Icon = isAutomatic ? Bot : User;
  // Automatic means "the system is meant to do this" - the one case where the line is
  // a caution, not just context. Manual is plain information.
  const tone = isAutomatic
    ? "border-amber-200 bg-amber-50 text-amber-800 dark:border-amber-700/60 dark:bg-amber-900/20 dark:text-amber-200"
    : "border-gray-200 bg-gray-50 text-gray-700 dark:border-gray-700 dark:bg-white/[0.03] dark:text-gray-300";

  return (
    <div
      role="status"
      className={`flex items-start gap-2 rounded-lg border px-3 py-2 text-xs ${tone}`}
    >
      <Icon className="mt-0.5 h-3.5 w-3.5 shrink-0" aria-hidden="true" />
      <div className="space-y-0.5">
        <p className="font-medium">{t(lineKeyFor(choice))}</p>
        {choice.target === "assignment" && isAutomatic && (
          <p>{t(`${KEY_PREFIX}.assignment_auto_override`)}</p>
        )}
        {appliedBySystem && <p>{t(`${KEY_PREFIX}.applied_by_system`)}</p>}
      </div>
    </div>
  );
}
