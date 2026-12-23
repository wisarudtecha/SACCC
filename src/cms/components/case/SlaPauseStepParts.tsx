// Building blocks the case and unit SOP steppers mount on their current step:
//   * `SlaPauseDeductedLabel`  — "Paused N min" label + interval breakdown, shown
//     on any step whose window had paused time (Option D's step label).
//   * `SlaPauseCurrentStepControl` — paused badge + "paused by … · time" + the
//     Pause/Resume button on the current step (button only when the host allows).
//
// Module scope on purpose (no component declared inside another component's
// body — a fresh component identity remounts the subtree on every render).
import { useTranslation } from "@/core/hooks/useTranslation";
import { formatTimeDifference } from "@/cms/utils/sla";
import { formatSlaEventTime } from "./slaPauseResume";
import { SlaPauseBreakdown } from "./SlaPauseBreakdown";
import { SlaPauseToggleButton } from "./SlaPauseToggleButton";
import type { ProgressSteps, SlaPauseControls } from "./sopStepTranForm";

/** Sub-second pauses would render "Paused 0s"; below 1s there is nothing to say. */
const MIN_VISIBLE_PAUSE_MS = 1000;

/** True when the step renders its own "Paused {duration}" chip. */
export function hasVisiblePausedDuration(step: ProgressSteps): boolean {
    return (step.pause?.own.pausedMs ?? 0) >= MIN_VISIBLE_PAUSE_MS;
}

export function SlaPauseDeductedLabel({ step }: { step: ProgressSteps }) {
    const { t, language } = useTranslation();
    const pausedMs = step.pause?.own.pausedMs ?? 0;
    if (!hasVisiblePausedDuration(step)) {
        return null;
    }
    const duration = formatTimeDifference(pausedMs, language);
    return (
        <SlaPauseBreakdown
            label={t("case.sla.paused_duration", { duration })}
            intervals={step.pause?.own.intervals ?? []}
        />
    );
}

export interface SlaPauseCurrentStepControlProps {
    controls?: SlaPauseControls;
    size?: "xxs" | "xs" | "sm";
    align?: "start" | "center";
    /**
     * When the step already shows its "Paused {duration}" chip, the plain
     * "SLA paused" badge is redundant — the host passes false then.
     */
    showPausedBadge?: boolean;
}

export function SlaPauseCurrentStepControl({
    controls,
    size = "xs",
    align = "center",
    showPausedBadge = true
}: SlaPauseCurrentStepControlProps) {
    const { t, language } = useTranslation();
    if (!controls) {
        return null;
    }
    const alignClass = align === "start" ? "items-start text-left" : "items-center text-center";
    const since = controls.pausedSinceMs !== null && controls.pausedSinceMs !== undefined && Number.isFinite(controls.pausedSinceMs)
        ? formatSlaEventTime(controls.pausedSinceMs / 1000, language)
        : "";
    const owner = controls.pausedOwner?.trim() ?? "";

    return (
        <div className={`flex flex-col gap-1 ${alignClass}`}>
            {controls.paused && showPausedBadge && (
                <span className="inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-2 py-0.5 text-[10.5px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-200">
                    <span aria-hidden="true">⏸</span>
                    {t("case.sla.status.paused")}
                </span>
            )}
            {controls.paused && owner !== "" && since !== "" && (
                <span className="whitespace-nowrap text-[10px] text-amber-700 dark:text-amber-300">
                    {t("case.sla.paused_since", { owner, time: since })}
                </span>
            )}
            {controls.canManage && (
                <SlaPauseToggleButton
                    paused={controls.paused}
                    pending={controls.pending}
                    targetLabel={controls.targetLabel}
                    size={size}
                    onConfirm={controls.onToggle}
                />
            )}
        </div>
    );
}
