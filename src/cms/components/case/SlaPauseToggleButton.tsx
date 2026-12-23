// Pause / Resume SLA button with its confirmation step.
//
// One component for every surface (case SOP step, unit SOP step, officer chip,
// assignment picker row) so the confirmation copy and the pending behaviour can
// never drift. It only reports the chosen action — the host owns the mutation,
// the payload and the toast (`useCaseSlaPauseResume` + `formatSlaToggleToast`).
import { useRef, useState } from "react";
import { createPortal } from "react-dom";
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

/**
 * Above the sticky SuperTopbar (`z-9999`) and the Radix dialogs (`z-100000`):
 * without its own stacking context above them, the `fixed inset-0` modal was
 * painted inside the stepper overlay stack (`z-20`) and got covered by the
 * SuperTopbar and the Overdue badge of the neighbouring step's overlay stack.
 */
const PORTAL_STACK_CLASS = "relative z-[200000] pointer-events-auto";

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
    const [portalToBody, setPortalToBody] = useState(true);
    const rootRef = useRef<HTMLSpanElement>(null);
    const next: SlaPauseResumeAction = paused ? "resume" : "pause";
    const labelKey = paused ? "case.sla.action.resume" : "case.sla.action.pause";

    const openConfirm = () => {
        // Inside a Radix dialog (OfficerDataModal, the assignment picker) keep the
        // modal INLINE: the dialog is already a z-100000 stacking context above the
        // topbar, and portaling out of it would drop the modal under the dialog's
        // `aria-hidden` + body pointer-events lock and outside its focus trap.
        // Everywhere else (case page SOP, officer chips) portal to `document.body`
        // so the overlay stacks' `z-20` and the topbar cannot paint over it.
        const insideDialog = Boolean(rootRef.current?.closest('[role="dialog"]'));
        setPortalToBody(!insideDialog);
        setIsConfirmOpen(true);
    };

    const modal = (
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
    );

    return (
        <span ref={rootRef} className="inline-flex">
            <Button
                size={size}
                variant={paused ? "primary" : "outline"}
                onClick={openConfirm}
                disabled={pending || disabled}
                className="whitespace-nowrap"
            >
                {pending ? t("case.sla.pending") : t(labelKey)}
            </Button>
            {isConfirmOpen && portalToBody && typeof document !== "undefined"
                ? createPortal(<div className={PORTAL_STACK_CLASS}>{modal}</div>, document.body)
                : modal}
        </span>
    );
}

export default SlaPauseToggleButton;
