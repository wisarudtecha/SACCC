import React from 'react';
import { CheckCircle, Circle } from 'lucide-react';
import { useTranslation } from '@/core/hooks/useTranslation';
import { getTimeDifference, isSlaViolated, ProgressStepPreviewProps } from '../sopStepTranForm';
import { CompactCountdownTimer } from '@/cms/components/countDownSla/countDownSla';
import { formatDate } from '@/core/utils/crud';
import { formatDuration } from '@/cms/components/Sla/formatSlaDuration';
import { SlaPauseCurrentStepControl, SlaPauseDeductedLabel, hasVisiblePausedDuration } from "../SlaPauseStepParts";


const ProgressStepPreviewUnit: React.FC<ProgressStepPreviewProps> = ({ progressSteps ,sliceIndex=true, slaControls }) => {
    const { t } = useTranslation();
    const filteredSteps = progressSteps.length === 6 && sliceIndex
        ? progressSteps.slice(1, -1)
        : progressSteps;
    const currentStepIndex = filteredSteps.findIndex(step => step.current);
    const currentStep = currentStepIndex >= 0 ? filteredSteps[currentStepIndex] : null;

    const calculateSlaPerformance = (step: any, previousStep: any) => {
        if (!step.sla || (!step.completed && !step.current) || !step.timeline?.completedAt || !previousStep?.timeline?.completedAt) {
            return null;
        }

        const startTime = new Date(previousStep.timeline.completedAt).getTime();
        const endTime = new Date(step.timeline.completedAt).getTime();
        // [previous.entry, step.entry] is `step.pause.elapsed`'s window; paused
        // time inside it is excluded (the backend does not deduct it).
        const actualDurationMs = Math.max(0, endTime - startTime - (step.pause?.elapsed.pausedMs ?? 0));
        const actualDurationMinutes = actualDurationMs / (1000 * 60);
        const slaDurationMinutes = step.sla;
        const difference = actualDurationMinutes - slaDurationMinutes;
        const isOverdue = difference > 0;

        return {
            actualDuration: actualDurationMinutes,
            slaDuration: slaDurationMinutes,
            difference: Math.abs(difference),
            isOverdue
        };
    };

    return (
        <div className="mb-6 flex justify-center">
            <div className="w-full max-w-4xl">
                {filteredSteps.map((step, index) => {
                    const isLastStep = index === filteredSteps.length - 1;
                    const nextStep = !isLastStep ? filteredSteps[index + 1] : null;
                    const violated = isSlaViolated(step);
                    const previousStep = index > 0 ? filteredSteps[index - 1] : null;
                    const slaPerformance = calculateSlaPerformance(step, previousStep);
                    const shouldShowActiveLine =
                        (step.completed && nextStep?.completed) ||
                        (step.completed && nextStep?.current) ||
                        (step.current);
                    // On-line overlays: the "Paused {duration}" chip makes the plain
                    // "SLA paused" badge redundant; the line grows to fit its overlays.
                    const hasPausedChip = hasVisiblePausedDuration(step);
                    const hasCurrentControl = Boolean(
                        step.current && slaControls && (slaControls.paused || slaControls.canManage)
                    );
                    const overlayTall = hasCurrentControl || hasPausedChip;

                    return (
                        <div key={step.id} className=" space-x-5 flex items-stretch relative min-h-[100px]">
                            {/* Left side - SLA Information */}
                            <div className="w-30 flex flex-col items-end relative">

                                {!step.completed && step.current && !slaPerformance && (
                                    <div className="text-xs text-blue-500 dark:text-blue-400 text-right">
                                        {t("progress.in_progress")}
                                    </div>
                                )}

                                {!step.completed && !step.current && (
                                    <div className="text-xs text-gray-400 dark:text-gray-500 text-right">
                                        {t("progress.pending")}
                                    </div>
                                )}

                                {/* SLA Performance - positioned at line height */}
                                {slaPerformance && (
                                    <div className="absolute bottom-[20px] right-6 text-xs text-right">
                                        {(step.sla || step.sla === 0) ? (
                                            <div className="text-xs text-gray-500 dark:text-gray-400 text-right">
                                                {t("progress.sla")}:{" "} {formatDuration(step.sla)}
                                            </div>
                                        ) :
                                            <div className="text-xs text-gray-500 dark:text-gray-400 text-right">
                                                {t("progress.no_sla")}
                                            </div>}
                                        <div className="text-gray-500 dark:text-gray-400">
                                            {t("progress.actual")}:{" "} {formatDuration(slaPerformance.actualDuration)}
                                        </div>
                                        <div className={`font-medium ${slaPerformance.isOverdue ? 'text-red-500' : 'text-green-500'}`}>
                                            {slaPerformance.isOverdue
                                                ? `${t("progress.overdue_by")} ${formatDuration(slaPerformance.difference)}`
                                                : `${t("progress.faster_by")} ${formatDuration(slaPerformance.difference)}`
                                            }
                                        </div>
                                    </div>
                                )}
                            </div>

                            {/* Center - Circle and Line */}
                            <div className="flex flex-col items-center relative">
                                {/* Circle */}
                                <div className={`
                                    w-8 h-8 rounded-full flex items-center justify-center border-2 bg-white dark:bg-gray-800 relative z-10 flex-shrink-0
                                    ${step.completed
                                        ? violated
                                            ? 'border-red-500 text-red-500'
                                            : 'border-blue-500 text-blue-500'
                                        : step.current
                                            ? violated ? 'border-red-500 text-red-500'
                                                : 'border-blue-500 text-blue-500'
                                            : 'border-gray-300 dark:border-gray-600 text-gray-400'
                                    }
                                `}>
                                    {step.completed ? (
                                        <CheckCircle className="w-5 h-5" />
                                    ) : (
                                        <Circle className={`w-3 h-3 ${step.current ? 'fill-current' : ''}`} />
                                    )}
                                </div>

                                {/* Connecting Line — stretches with the row so it never breaks;
                                    every badge is an overlay centered ON the line (like Overdue). */}
                                {!isLastStep && (
                                    <div className={`relative w-0.5 flex-1 flex items-center justify-center ${overlayTall ? "min-h-[170px]" : "min-h-20"}`}>
                                        <div className={`
                                            w-full h-full
                                            ${step.current ? 'bg-gray-300 dark:bg-gray-600' :
                                                shouldShowActiveLine ? 'bg-blue-500' : 'bg-gray-300 dark:bg-gray-600'}
                                        `} />

                                        {/* Centred by flexbox, NOT translate: a transformed
                                            ancestor traps the confirmation modal's
                                            `position: fixed` inside this line box. */}
                                        <div className="absolute inset-0 z-20 flex flex-col items-center justify-center gap-1">
                                            {/* Time Difference Badge */}
                                            {index < filteredSteps.length - 1 && filteredSteps[index + 1]?.timeline?.completedAt && !filteredSteps[index + 1]?.nextStage && (() => {
                                                const nextStepViolated = isSlaViolated(filteredSteps[index + 1]);
                                                const timeDiff = getTimeDifference(step, filteredSteps[index + 1]);
                                                return timeDiff ? (
                                                    <div className={`
                                                        ${!nextStepViolated
                                                            ? "bg-blue-100 dark:bg-blue-900 text-blue-600 dark:text-blue-300"
                                                            : "bg-red-100 dark:bg-red-900 border-red-500 text-red-500 dark:text-red-300"
                                                        } px-2 py-1 rounded text-xs font-medium whitespace-nowrap shadow-sm
                                                    `}>
                                                        {timeDiff}
                                                    </div>
                                                ) : null;
                                            })()}

                                            {/* Countdown Timer for Next Step */}
                                            {index < filteredSteps.length - 1 &&
                                                filteredSteps[index + 1]?.nextStage &&
                                                currentStep?.timeline?.completedAt &&
                                                filteredSteps[index + 1]?.sla ?
                                                <CompactCountdownTimer
                                                    createdAt={currentStep?.timeline?.completedAt}
                                                    sla={filteredSteps[index + 1].sla}
                                                    size="sm"
                                                    className="px-2 py-1 rounded-md text-xs font-medium shadow-sm"
                                                    pausedBeforeMs={currentStep?.pause?.own.closedMs ?? 0}
                                                    pauseStartedAtMs={currentStep?.pause?.own.openStartedAtMs ?? null}
                                                />
                                                : null
                                            }

                                            {/* Paused chip + Pause/Resume live ON the line; the plain
                                                "SLA paused" badge is dropped when the paused chip shows. */}
                                            <SlaPauseDeductedLabel step={step} />
                                            {step.current && (
                                                <SlaPauseCurrentStepControl
                                                    controls={slaControls}
                                                    size="xs"
                                                    showPausedBadge={!hasPausedChip}
                                                />
                                            )}
                                        </div>
                                    </div>
                                )}
                                {isLastStep && (hasPausedChip || hasCurrentControl) && (
                                    <div className="mt-2 z-20 flex flex-col items-center gap-1">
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
                            </div>

                            {/* Right side - Step Information */}
                            <div className="flex-1 pt-1">
                                <div className={`
                                    text-sm font-medium mb-1 leading-tight
                                    ${step.completed
                                        ? 'text-blue-600 dark:text-blue-400'
                                        : step.current
                                            ? 'text-blue-600 dark:text-blue-400'
                                            : 'text-gray-500 dark:text-gray-400'
                                    }
                                `}>
                                    {step.title}
                                </div>

                                {step.timeline?.completedAt && (
                                    <div className="text-xs text-gray-400 dark:text-gray-500 leading-tight">
                                        {formatDate(
                                            new Date(new Date(step.timeline.completedAt).getTime()).toISOString()
                                        )}
                                    </div>
                                )}

                                {step.description && (
                                    <div className="text-xs text-gray-500 dark:text-gray-400 mt-1 leading-tight">
                                        {step.description}
                                    </div>
                                )}

                                {/* Due time for next step */}
                                {step.nextStage && currentStep?.timeline?.completedAt && step.sla && step.sla != 0 ? (
                                    <div className="text-xs text-gray-400 dark:text-gray-500 leading-tight mt-1">
                                        {t("case.sop_card.due")}: {formatDate(
                                            new Date(new Date(currentStep.timeline.completedAt).getTime() + (step.sla * 60 * 1000) + (currentStep.pause?.own.pausedMs ?? 0)).toISOString()
                                        )}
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

export default ProgressStepPreviewUnit;