// The assignment TARGET selector for one case sub-type: PIC or CASE ASSIGNMENT.
//
// WHY THIS EXISTS SEPARATELY FROM `StageModeControl`: until 2026-11-25 a row showed two
// independent controls (one per stage) and an admin could set both, which left the
// stored document saying two different things about one sub-type. The target is now a
// CHOICE (decision T1): pick one mode first, then its Not set / Auto / Manual status -
// so this control comes first and the status control stays disabled until it is used.
//
// Same radiogroup mechanics as `StageModeControl` on purpose (role="radio", roving
// tabindex, arrow keys, Home/End): one selection out of a fixed set is a radio group,
// and a pair of aria-pressed toggles would announce "two independent switches".
import type { KeyboardEvent } from "react";
import { Route, User } from "lucide-react";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  ASSIGNMENT_MODE_TARGETS,
  type AssignmentModeTarget,
} from "@/core/types/organization";

const TARGET_LABEL_KEYS: Record<AssignmentModeTarget, string> = {
  pic: "settings.assignment.mode_table.column_pic",
  assignment: "settings.assignment.mode_table.column_assignment",
};

const TARGET_ICONS: Record<AssignmentModeTarget, typeof User> = {
  pic: User,
  assignment: Route,
};

interface AssignmentTargetControlProps {
  /** null = no target chosen yet (no stored entry and no pending choice). */
  value: AssignmentModeTarget | null;
  onChange: (target: AssignmentModeTarget) => void;
  /** Screen-reader context, e.g. "101-Fire Alarm - assignment mode". */
  ariaLabel: string;
}

export function AssignmentTargetControl({
  value,
  onChange,
  ariaLabel,
}: AssignmentTargetControlProps) {
  const { t } = useTranslation();
  const selectedIndex = value === null ? -1 : ASSIGNMENT_MODE_TARGETS.indexOf(value);
  const lastIndex = ASSIGNMENT_MODE_TARGETS.length - 1;

  const handleKeyDown = (event: KeyboardEvent<HTMLDivElement>) => {
    let nextIndex: number | null = null;

    if (event.key === "ArrowRight" || event.key === "ArrowDown") {
      nextIndex = selectedIndex >= lastIndex ? 0 : selectedIndex + 1;
    } else if (event.key === "ArrowLeft" || event.key === "ArrowUp") {
      nextIndex = selectedIndex <= 0 ? lastIndex : selectedIndex - 1;
    } else if (event.key === "Home") {
      nextIndex = 0;
    } else if (event.key === "End") {
      nextIndex = lastIndex;
    }

    if (nextIndex === null) {
      return;
    }
    event.preventDefault();
    onChange(ASSIGNMENT_MODE_TARGETS[nextIndex]);
    // Move focus with the selection, which is what a radiogroup does.
    const buttons = event.currentTarget.querySelectorAll<HTMLButtonElement>('[role="radio"]');
    buttons[nextIndex]?.focus();
  };

  return (
    <div
      role="radiogroup"
      aria-label={ariaLabel}
      onKeyDown={handleKeyDown}
      className="inline-flex items-center gap-0.5 rounded-lg bg-gray-100 p-0.5 dark:bg-gray-800"
    >
      {ASSIGNMENT_MODE_TARGETS.map((target) => {
        const isSelected = target === value;
        const Icon = TARGET_ICONS[target];

        return (
          <button
            key={target}
            type="button"
            role="radio"
            aria-checked={isSelected}
            // Roving tabindex: the group is one tab stop, arrows move inside it.
            tabIndex={isSelected ? 0 : -1}
            onClick={() => onChange(target)}
            className={`inline-flex items-center gap-1.5 rounded-md px-2.5 py-1 text-xs font-medium transition-colors ${
              isSelected
                ? "bg-white text-gray-900 shadow-sm dark:bg-gray-700 dark:text-white"
                : "text-gray-500 hover:text-gray-800 dark:text-gray-400 dark:hover:text-gray-200"
            }`}
          >
            <Icon className="h-3.5 w-3.5 shrink-0" aria-hidden="true" />
            <span className="whitespace-nowrap">{t(TARGET_LABEL_KEYS[target])}</span>
          </button>
        );
      })}
    </div>
  );
}
