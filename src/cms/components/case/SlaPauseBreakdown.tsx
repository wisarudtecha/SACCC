// "Paused 2m" label + popover listing the paused intervals of one SOP step.
//
// Presentational only: the intervals come from the pause accounting
// (`slaPauseAccounting.ts`), already clipped to the step's window. No arithmetic
// here — the displayed duration is the sum the label was built from. Toggled by
// click (not hover-only) so it works on touch and with a keyboard, closes on
// Escape and on an outside click, and exposes `aria-expanded`/`aria-controls`.
import { useEffect, useId, useRef, useState } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import { formatTimeDifference } from "@/cms/utils/sla";
import type { SlaPauseInterval } from "./slaPauseAccounting";
import { formatSlaEventTime, resolveSlaEventSource } from "./slaPauseResume";

export type SlaPauseBreakdownSize = "compact" | "xxs" | "xs" | "sm";

export interface SlaPauseBreakdownProps {
    /** Already-localised label, e.g. `t("case.sla.paused_duration", { duration })`. */
    label: string;
    intervals: readonly SlaPauseInterval[];
    /**
     * Trigger height. `xxs|xs|sm` copy the Button padding/text classes so an inline
     * chip is the SAME HEIGHT as the buttons on its row (28/36/44 px). `compact`
     * is the original small chip used inside the SOP steppers.
     */
    size?: SlaPauseBreakdownSize;
}

const SIZE_CLASSES: Record<SlaPauseBreakdownSize, string> = {
    compact: "px-1.5 py-0.5 text-[10.5px]",
    xxs: "px-3 py-1.5 text-xs",
    xs: "px-3 py-2.5 text-xs",
    sm: "px-4 py-3 text-sm"
};

export function SlaPauseBreakdown({ label, intervals, size = "compact" }: SlaPauseBreakdownProps) {
    const { t, language } = useTranslation();
    const [isOpen, setIsOpen] = useState(false);
    const panelId = useId();
    const rootRef = useRef<HTMLSpanElement>(null);

    useEffect(() => {
        if (!isOpen) {
            return;
        }
        const handlePointerDown = (event: MouseEvent) => {
            if (rootRef.current && !rootRef.current.contains(event.target as Node)) {
                setIsOpen(false);
            }
        };
        const handleKeyDown = (event: KeyboardEvent) => {
            if (event.key === "Escape") {
                setIsOpen(false);
            }
        };
        document.addEventListener("mousedown", handlePointerDown);
        document.addEventListener("keydown", handleKeyDown);
        return () => {
            document.removeEventListener("mousedown", handlePointerDown);
            document.removeEventListener("keydown", handleKeyDown);
        };
    }, [isOpen]);

    if (intervals.length === 0) {
        return null;
    }

    return (
        <span ref={rootRef} className="relative inline-flex">
            <button
                type="button"
                aria-expanded={isOpen}
                aria-controls={panelId}
                onClick={() => setIsOpen((previous) => !previous)}
                className={`inline-flex items-center gap-1 whitespace-nowrap rounded-lg font-medium ring-1 ring-inset ring-amber-300 bg-amber-50 text-amber-800 transition hover:bg-amber-100 dark:ring-amber-700 dark:bg-amber-900/30 dark:text-amber-200 ${SIZE_CLASSES[size]}`}
            >
                <span aria-hidden="true">⏸</span>
                {label}
            </button>
            {isOpen && (
                <div
                    id={panelId}
                    role="group"
                    aria-label={t("case.sla.breakdown.title")}
                    className="absolute left-0 top-full z-50 mt-1 w-max max-w-[20rem] rounded-lg border border-gray-200 bg-white p-2 text-left text-[11px] shadow-lg dark:border-gray-700 dark:bg-gray-800"
                >
                    <div className="mb-1 text-[11px] font-semibold text-gray-700 dark:text-gray-200">
                        {t("case.sla.breakdown.title")}
                    </div>
                    <ul className="space-y-1">
                        {intervals.map((interval, index) => {
                            const startLabel = formatSlaEventTime(interval.startMs / 1000, language);
                            const endLabel = interval.endMs === null
                                ? t("case.sla.breakdown.open_end")
                                : formatSlaEventTime(interval.endMs / 1000, language);
                            const durationLabel = interval.endMs === null
                                ? ""
                                : formatTimeDifference(interval.endMs - interval.startMs, language);
                            const sourceLabel = resolveSlaEventSource(interval.source, t);
                            const owner = interval.owner?.trim() ?? "";
                            const meta = [owner, sourceLabel].filter((part) => part !== "").join(" · ");
                            return (
                                <li key={`${interval.startMs}-${interval.endMs ?? "open"}-${index}`} className="text-gray-600 dark:text-gray-300">
                                    <span className="text-amber-700 dark:text-amber-300">⏸</span>{" "}
                                    <span className="font-medium text-gray-800 dark:text-gray-100">
                                        {startLabel} – {endLabel}
                                    </span>
                                    {durationLabel ? <span> ({durationLabel})</span> : null}
                                    {meta ? <span> · {meta}</span> : null}
                                </li>
                            );
                        })}
                    </ul>
                </div>
            )}
        </span>
    );
}

export default SlaPauseBreakdown;
