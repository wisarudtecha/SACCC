// One hook owns a pause/resume request: payload, per-scope pending flag, the
// verdict, and the UNCONDITIONAL refresh.
//
// Why the refresh is in `finally`: the write's visible effect is "the SOP times
// and the paused badge changed", which is the server's answer to re-read. A
// conclusive failure envelope is already converted into an RTK error upstream,
// but an answer this client cannot read (reworded msg, missing status, HTTP-style
// "401") is still an answer the server may have acted on — so the caller's
// `onChanged` runs on success, rejection and thrown request alike. The toast
// wording is chosen from the returned `SlaToggleResult`, never from "unwrap
// resolved" alone.
import { useCallback, useRef, useState } from "react";
import type { SlaPauseResumeAction } from "@/cms/types/dispatch";
import {
    usePostPauseCaseSlaMutationMutation,
    usePostResumeCaseSlaMutationMutation
} from "@/cms/store/api/dispatch";
import {
    buildSlaEventInput,
    readSlaFailureMessage,
    readSlaMutationOutcome,
    slaScopeKey,
    type SlaScope,
    type SlaTarget,
    type SlaToggleResult
} from "./slaPauseResume";

export interface UseCaseSlaPauseResumeOptions {
    caseId: string;
    /**
     * Called after the request left the browser, whatever the outcome — the
     * caller re-reads `SOPCase` and its per-unit SOPs here (in `finally`).
     */
    onChanged?: () => void | Promise<void>;
}

export interface UseCaseSlaPauseResumeResult {
    /** `"case"` or the unit id while that scope's request is in flight; null when idle. */
    pendingKey: string | null;
    toggle: (scope: SlaScope, next: SlaPauseResumeAction) => Promise<SlaToggleResult>;
}

const normalizeUnitId = (scope: SlaScope): string | null => {
    const trimmed = typeof scope.unitId === "string" ? scope.unitId.trim() : "";
    return trimmed === "" ? null : trimmed;
};

export function useCaseSlaPauseResume(
    options: UseCaseSlaPauseResumeOptions
): UseCaseSlaPauseResumeResult {
    const [pendingKey, setPendingKey] = useState<string | null>(null);
    // Synchronous guard: two clicks in one tick both see the old state value.
    const pendingRef = useRef<string | null>(null);
    const onChangedRef = useRef(options.onChanged);
    onChangedRef.current = options.onChanged;

    const [pauseSla] = usePostPauseCaseSlaMutationMutation();
    const [resumeSla] = usePostResumeCaseSlaMutationMutation();
    const caseId = options.caseId;

    const toggle = useCallback(
        async (scope: SlaScope, next: SlaPauseResumeAction): Promise<SlaToggleResult> => {
            const unitId = normalizeUnitId(scope);
            const target: SlaTarget = unitId ? "unit" : "case";
            const key = slaScopeKey({ unitId });
            const input = buildSlaEventInput({ caseId, unitId });

            if (!input) {
                // Never send a partial payload: an empty `unitId` would be stripped
                // by the mapper and the server would read it as the case-level action.
                return { ok: false, action: next, target, unitId, reason: "invalid-payload", message: "" };
            }

            if (pendingRef.current === key) {
                return { ok: false, action: next, target, unitId, reason: "busy", message: "" };
            }

            pendingRef.current = key;
            setPendingKey(key);

            let result: SlaToggleResult;
            try {
                const mutation = next === "pause" ? pauseSla : resumeSla;
                const response = await mutation(input).unwrap();
                if (readSlaMutationOutcome(response) === "ok") {
                    result = { ok: true, action: next, target, unitId };
                } else {
                    result = {
                        ok: false,
                        action: next,
                        target,
                        unitId,
                        reason: "rejected",
                        message: readSlaFailureMessage(response)
                    };
                }
            } catch (error) {
                result = {
                    ok: false,
                    action: next,
                    target,
                    unitId,
                    reason: "request",
                    message: readSlaFailureMessage(error)
                };
            } finally {
                try {
                    await onChangedRef.current?.();
                } catch (refreshError) {
                    console.error("SLA pause/resume refresh failed:", refreshError);
                }
                pendingRef.current = null;
                setPendingKey(null);
            }

            return result;
        },
        [caseId, pauseSla, resumeSla]
    );

    return { pendingKey, toggle };
}
