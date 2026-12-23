// components/progress/ProgressBar.tsx
import React from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
    isSlaViolated,
    ProgressStepPreviewProps,
} from "../sopStepTranForm";
import { CompactCountdownTimer } from "@/cms/components/countDownSla/countDownSla";
import { formatDate } from "@/core/utils/crud";
import { StepCircle, TimeBadge } from "@/cms/components/Sla/Sla";
import { SlaPauseCurrentStepControl, SlaPauseDeductedLabel, hasVisiblePausedDuration } from "../SlaPauseStepParts";

const formatAdjustedDate = (date: string | Date) =>
    formatDate(
        new Date(new Date(date).getTime()).toISOString()
    );


const formatDueDate = (date: string | Date, sla: number, pausedMs: number = 0) =>
    formatDate(
        new Date(
            new Date(date).getTime() + sla * 60 * 1000 + pausedMs
        ).toISOString()
    );

const ProgressStepPreview: React.FC<ProgressStepPreviewProps> = ({
    progressSteps,
    slaControls,
}) => {
    const { t } = useTranslation();
    const currentStepIndex = progressSteps.findIndex((s) => s.current);
    const currentStep =
        currentStepIndex >= 0 ? progressSteps[currentStepIndex] : null;
    // The desktop stepper keeps every title on the SAME baseline: when any step
    // carries a paused chip / pause control overlay, the band under the line is
    // reserved for all steps (otherwise each step's text starts at a different
    // height and the row looks ragged).
    const desktopReservesOverlayBand = progressSteps.some((step) =>
        hasVisiblePausedDuration(step) ||
        Boolean(step.current && slaControls && (slaControls.paused || slaControls.canManage))
    );
    
    return (
        <div className="mb-4 sm:mb-6 w-full">
            {/* Mobile Layout */}
            <div className="block sm:hidden">
                {progressSteps.map((step, index) => {
                    const isLastStep = index === progressSteps.length - 1;
                    const violated = isSlaViolated(step);
                    const previousStep = index > 0 ? progressSteps[index - 1] : null;

                    return (
                        <div
                            key={step.id}
                            className={`flex items-start space-x-3 relative ${isLastStep ? "" : "pb-3"}`}
                        >
                            {/* Stretches to the row bottom so the line reaches the next circle
                                (was a fixed h-13 that broke as soon as the row grew). */}
                            {!isLastStep && (
                                <div className="absolute left-4 top-8 bottom-0 w-0.5 bg-gray-300 dark:bg-gray-600 z-0" />
                            )}

                            <StepCircle
                                completed={step.completed}
                                current={step.current as boolean}
                                violated={violated}
                                step={step}
                                previousStep={previousStep}
                            />

                            <div className="flex-1 min-w-0 pt-1">
                                <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between">
                                    <div
                                        className={`text-sm font-medium mb-1 ${step.completed || step.current
                                            ? "text-blue-600 dark:text-blue-400"
                                            : "text-gray-500 dark:text-gray-400"
                                            }`}
                                    >
                                        {step.title}
                                    </div>

                                    <div className="flex flex-col space-y-1">
                                        {step.timeline?.completedAt && (
                                            <div className="text-xs text-gray-400 dark:text-gray-500">
                                                {formatAdjustedDate(step.timeline.completedAt)}
                                            </div>
                                        )}

                                        {index > 0 &&
                                            progressSteps[index - 1] &&
                                            step.timeline?.completedAt && (
                                                <TimeBadge
                                                    from={progressSteps[index - 1]}
                                                    to={step}
                                                    violated={violated}
                                                />
                                            )}

                                        {step.nextStage &&
                                            currentStep?.timeline?.completedAt &&
                                            step.sla ? (
                                            <>
                                                <div className="text-xs text-gray-400 dark:text-gray-500 leading-tight">
                                                    {t("case.sop_card.due")}:{" "} {formatDueDate(currentStep.timeline.completedAt, step.sla, currentStep.pause?.own.pausedMs ?? 0)}
                                                </div>
                                                <CompactCountdownTimer
                                                    createdAt={currentStep.timeline.completedAt}
                                                    sla={step.sla}
                                                    size="sm"
                                                    className="px-2 py-1 rounded-md text-xs font-medium self-start"
                                                    pausedBeforeMs={currentStep.pause?.own.closedMs ?? 0}
                                                    pauseStartedAtMs={currentStep.pause?.own.openStartedAtMs ?? null}
                                                />
                                            </>
                                        ) : null}
                                    </div>
                                </div>
                                <div className="mt-1 flex flex-wrap items-center gap-1">
                                    <SlaPauseDeductedLabel step={step} />
                                </div>
                                {step.current && (
                                    <div className="mt-1">
                                        <SlaPauseCurrentStepControl
                                            controls={slaControls}
                                            size="xs"
                                            align="start"
                                            showPausedBadge={!hasVisiblePausedDuration(step)}
                                        />
                                    </div>
                                )}
                            </div>
                        </div>
                    );
                })}
            </div>

            {/* Desktop Layout */}
            <div
                className="hidden sm:flex items-start justify-between relative"
                style={{ minHeight: "120px" }}
            >
                {progressSteps.map((step, index) => {
                    const isLastStep = index === progressSteps.length - 1;
                    const nextStep = !isLastStep ? progressSteps[index + 1] : null;
                    const violated = isSlaViolated(step);
                    const previousStep = index > 0 ? progressSteps[index - 1] : null;

                    const activeLine =
                        (step.completed && nextStep?.completed) ||
                        (step.completed && nextStep?.current) ||
                        step.current;
                    // Everything the step adds to the timeline lives as a single stack
                    // ON the line (same place as the Overdue / elapsed badges); the text
                    // block moves down when that stack is tall so nothing overlaps.
                    const hasPausedChip = hasVisiblePausedDuration(step);
                    const hasCurrentControl = Boolean(
                        step.current && slaControls && (slaControls.paused || slaControls.canManage)
                    );
                    const hasPauseOverlay = hasPausedChip || hasCurrentControl;
                    const hasTimeBadge =
                        index > 0 &&
                        Boolean(progressSteps[index - 1]) &&
                        Boolean(step.timeline?.completedAt) &&
                        !step.nextStage;
                    const hasCountdown = Boolean(step.nextStage && currentStep?.timeline?.completedAt && step.sla);
                    const hasLineOverlay = hasTimeBadge || hasCountdown || hasPauseOverlay;
                    const textTopClass = desktopReservesOverlayBand ? "mt-24" : "mt-6";

                    return (
                        <div
                            key={step.id}
                            className="flex flex-col items-center relative flex-1"
                        >
                            {/* Line */}
                            <div
                                className="absolute top-4 left-0 w-full h-0.5 z-0 flex"
                                style={{ transform: "translateY(-1px)" }}
                            >
                                {step.current ? (
                                    <>
                                        <div
                                            className={`w-1/2 h-full ${activeLine
                                                ? "bg-blue-500"
                                                : "bg-gray-300 dark:bg-gray-600"
                                                }`}
                                        />
                                        <div className="w-1/2 h-full bg-gray-300 dark:bg-gray-600" />
                                    </>
                                ) : (
                                    <div
                                        className={`w-full h-full ${activeLine
                                            ? "bg-blue-500"
                                            : "bg-gray-300 dark:bg-gray-600"
                                            }`}
                                    />
                                )}
                            </div>

                            <StepCircle
                                completed={step.completed}
                                current={step.current as boolean}
                                violated={violated}
                                step={step}
                                previousStep={previousStep}
                            />

                            {hasLineOverlay && (
                                // Centred on the line WITHOUT translate: a translated ancestor
                                // would trap the confirmation modal's `position: fixed` inside
                                // this overlay box (see SlaPauseToggleButton). A zero-width
                                // column with centered children puts the stack on the junction.
                                <div className="absolute top-1 left-0 z-20 flex w-0 flex-col items-center gap-1">
                                    {hasTimeBadge && (
                                        <TimeBadge
                                            from={progressSteps[index - 1]}
                                            to={step}
                                            violated={violated}
                                        />
                                    )}

                                    {hasCountdown && currentStep?.timeline?.completedAt && (
                                        <CompactCountdownTimer
                                            createdAt={currentStep.timeline.completedAt}
                                            sla={step.sla}
                                            size="sm"
                                            pausedBeforeMs={currentStep.pause?.own.closedMs ?? 0}
                                            pauseStartedAtMs={currentStep.pause?.own.openStartedAtMs ?? null}
                                        />
                                    )}

                                    {/* Paused chip + Pause/Resume overlay the line (like
                                        Overdue); the "SLA paused" badge is hidden when the
                                        paused chip is shown. */}
                                    <SlaPauseDeductedLabel step={step} />
                                    {step.current && (
                                        <SlaPauseCurrentStepControl
                                            controls={slaControls}
                                            size="xs"
                                            showPausedBadge={!hasPausedChip}
                                        />
                                    )}
                                </div>
                            )}

                            <div className={`text-center px-1 md:px-2 ${textTopClass}`}>
                                <div
                                    className={`text-xs md:text-sm font-medium mb-1 leading-tight ${step.completed || step.current
                                        ? "text-blue-600 dark:text-blue-400"
                                        : "text-gray-500 dark:text-gray-400"
                                        }`}
                                >
                                    {step.title}
                                </div>

                                {step.timeline?.completedAt && (
                                    <div className="text-xs text-gray-400 dark:text-gray-500 leading-tight">
                                        {formatAdjustedDate(step.timeline.completedAt)}
                                    </div>
                                )}

                                {step.nextStage &&
                                    currentStep?.timeline?.completedAt &&
                                    step.sla ? (
                                    <div className="text-xs text-gray-400 dark:text-gray-500 leading-tight">
                                        {t("case.sop_card.due")}:{" "}
                                        {formatDueDate(currentStep.timeline.completedAt, step.sla, currentStep.pause?.own.pausedMs ?? 0)}
                                    </div>
                                ) : null}
                            </div>
                        </div>
                    );
                })}
            </div>
        </div>
    );
};

export default ProgressStepPreview;