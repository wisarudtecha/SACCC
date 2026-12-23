// Pause / Resume SLA button with its confirmation step.
//
// One component for every surface (case SOP step, unit SOP step, officer chip,
// assignment picker row) so the confirmation copy and the pending behaviour can
// never drift. It only reports the chosen action — the host owns the mutation,
// the payload and the toast (`useCaseSlaPauseResume` + `formatSlaToggleToast`).
import { useState } from "react";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import type { SlaPauseResumeAction } from "@/cms/types/dispatch";
import { ConfirmationModal } from "./modal/ConfirmationModal";

export interface SlaPauseToggleButtonProps {
    paused: boolean;
    pending: boolean;
    disabled?: boolean;
    /** Already-localised target text for the confirmation dialog. */
    targetLabel: string;
    size?: "xxs" | "xs" | "sm";
    onConfirm: (next: SlaPauseResumeAction) => void;
}

export function SlaPauseToggleButton({
    paused,
    pending,
    disabled = false,
    targetLabel,
    size = "xs",
    onConfirm
}: SlaPauseToggleButtonProps) {
    const { t } = useTranslation();
    const [isConfirmOpen, setIsConfirmOpen] = useState(false);
    const next: SlaPauseResumeAction = paused ? "resume" : "pause";
    const labelKey = paused ? "case.sla.action.resume" : "case.sla.action.pause";

    return (
        <span className="inline-flex">
            <Button
                size={size}
                variant={paused ? "primary" : "outline"}
                onClick={() => setIsConfirmOpen(true)}
                disabled={pending || disabled}
                className="whitespace-nowrap"
            >
                {pending ? t("case.sla.pending") : t(labelKey)}
            </Button>
            <ConfirmationModal
                isOpen={isConfirmOpen}
                onClose={() => setIsConfirmOpen(false)}
                onConfirm={() => onConfirm(next)}
                title={t(paused ? "case.sla.confirm.resume_title" : "case.sla.confirm.pause_title", { target: targetLabel })}
                description={t(paused ? "case.sla.confirm.resume_detail" : "case.sla.confirm.pause_detail", { target: targetLabel })}
                confirmButtonText={t(labelKey)}
                confirmButtonVariant={paused ? "primary" : "outline"}
                cancelButtonText={t("common.cancel")}
            />
        </span>
    );
}

export default SlaPauseToggleButton;
