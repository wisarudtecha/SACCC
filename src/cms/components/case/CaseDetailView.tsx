"use client"

import { useCallback, useMemo, useState, useEffect, memo, useRef } from "react"
import { ArrowLeft, Paperclip } from "lucide-react"
import Button from "@/core/components/ui/button/Button"
import PageMeta from "@/core/components/common/PageMeta"
import { FormFieldWithNode } from "@/cms/components/interface/FormField"
// import AssignOfficerModal from "@/cms/components/assignOfficer/AssignOfficerModel"
import { getAvatarIconFromString } from "../avatar/createAvatarFromString"
import type { Custommer } from "@/cms/types";
import React from "react"
import FormFieldValueDisplay from "./CaseDisplay"
import PreviewDataBeforeSubmit from "./PreviewCaseData"
import { Customer, useLazyGetCustommerByPhoneNoQuery } from "@/cms/store/api/custommerApi"
import { CreateCase, usePatchUpdateCaseMutation } from "@/cms/store/api/caseApi" // REMOVED: usePostCreateCaseMutation
import { mergeCaseTypeAndSubType } from "../caseTypeSubType/mergeCaseTypeAndSubType"
import { findCaseTypeSubTypeByTypeIdSubTypeId } from "../caseTypeSubType/findCaseTypeSubTypeByMergeName"
import { useGetCaseSopQuery, useLazyGetSopUnitQuery, usePostCancelCaseMutationMutation, usePostCancelUnitMutationMutation, usePostDispacthMutationMutation } from "@/cms/store/api/dispatch"
import { Area } from "@/cms/store/api/area"
import { CaseCard } from "./sopCard"
import { CaseDetails, CaseEntity, caseResults, FileItem } from "@/cms/types/case"
import CreateSubCaseModel from "./subCase/subCaseModel"
import dispatchUpdateLocate from "./caseLocalStorage.tsx/caseLocalStorage"
import { useNavigate, useParams, useSearchParams } from "react-router-dom"
import Panel from "./CasePanel"
import OfficerDataModal from "./OfficerDataModal"
import { AcknowledgedStatus, cancelAndCloseStatus, CaseStatusInterface, closeStatus, doneStatus, RequestCloesStage } from "../ui/status/status"
import { ConfirmationModal } from "./modal/ConfirmationModal"
import { CaseDetailsModal } from "./modal/CaseDetailsModal"
import { useWebSocket } from "@/core/components/websocket/websocket"
import { useTranslation } from "@/core/hooks/useTranslation";
import { COMMON_INPUT_CSS, resultStringLimit, source } from "./constants/caseConstants";
import { CaseFormFields } from "./caseFormFields";
import { CaseTypeSubType } from "../interface/CaseType"
import { getDaysDifference, getLocalISOString, TodayDate } from "../date/DateToString"
import { validateCaseForSubmission } from "./caseDataValidation/caseDataValidation"
import { usePiiMasker } from "@/core/hooks/useMaskedValue"
import { canEditCasePhoneNo } from "@/core/security/piiFields"
import { SearchableSelect } from "../SearchInput/SearchSelectInput"
import { usePermissions, useToast } from "@/core/hooks"
import { ToastContainer } from "@/core/components/crud/ToastContainer"
import AssignOfficerModal from "../assignOfficer/singleAssignOfficer"
import CaseMessageHistoryModal from "@/cms/components/message-history/CaseMessageHistoryModal"
import SendEmailDrawer from "@/cms/components/message-history/send/SendEmailDrawer"
import { readCaseBackTarget } from "@/cms/utils/caseBackTarget"
import { AssignmentModeNotice } from "../assignOfficer/AssignmentModeNotice"
import { useOrgAssignmentMode } from "@/cms/components/admin/system-configuration/settings/useOrgAssignmentMode"
import { readDeleteOutcome } from "@/core/utils/apiResponseStatus"
import { readEnvelopeStatus } from "@/core/utils/apiResponseStatus"
import { buildCloseCaseDispatches } from "./closeCaseDispatch"
import { resolveOfficerLabel } from "@/cms/utils/officerIdentity"
import { joinAssignedUnits, readAssignedUnits } from "./assignedUnits"
import { useCaseSlaPauseResume } from "./useCaseSlaPauseResume"
import {
    canToggleSlaOnCase,
    formatSlaToggleToast,
    readPauseResumeEvents,
    readSlaPaused,
    readSlaPauseState,
    SLA_PAUSE_PERMISSION,
    type SlaScope
} from "./slaPauseResume"
import type { SlaPauseControls } from "./sopStepTranForm"
import { SlaPauseToggleButton } from "./SlaPauseToggleButton"
import { SlaPauseBreakdown } from "./SlaPauseBreakdown"
import { summarizeWindowPauses, toPauseIntervals } from "./slaPauseAccounting"
import { formatTimeDifference } from "@/cms/utils/sla"
import { stripDisplayOnlyCaseFields } from "@/cms/utils/caseUpdatePayload"
import TextAreaWithCounter from "@/core/components/form/input/TextAreaWithCounter"
import { UnitWithSop, Unit, CaseSopUnit, CaseSop, CancelCase, CancelUnit, type SlaPauseResumeAction } from "@/cms/types/dispatch"
import removeCaseFromLocalStore from "./caseLocalStorage.tsx/removeCaseFromLocalStore"
// Type-only: the staff map itself stays behind CaseDisplay's lazy import.
import type { StaffMarker } from "./createCase/map/staff/staffTypes"
import AttachedFiles from "@/cms/components/Attachment/AttachmentPreviewList"
import { isAttachment, validateFile } from "@/cms/components/Attachment/AttachmentConv"
import { buildAttachmentDeleteBody } from "./deleteCaseAttachment"
import { useDeleteFileMutationMutation, usePostUploadFileMutationMutation } from "@/core/store/api/file"
import { updateCaseInLocalStorage } from "./caseLocalStorage.tsx/caseListUpdate"
import RetryButton from "@/core/components/form/input/RetryButton"

interface schedule {
    isSchedule: boolean,
    scheduleDate: string
}

/**
 * A staff member picked on the map, waiting for the dispatcher to confirm.
 * Carries only what the confirmation dialog and the two existing mutations need,
 * so the map never has to hand a full `Unit` back up.
 */
interface MapStaffAction {
    action: "assign" | "cancel";
    unitId: string;
    username: string;
    /** Display name, for the confirmation dialog only. */
    unitName: string;
}

const CaseHeader = memo(({
    disablePageMeta,
    onBack,
    onOpenCustomerPanel,
}: {
    disablePageMeta?: boolean;
    onBack?: () => void;
    onOpenCustomerPanel: () => void;
}) => {
    const { t } = useTranslation()
    return (
        <div className="shrink-0">
            <div>
                <div className="flex items-center justify-between">
                    {!disablePageMeta && (
                        <div className="flex items-center space-x-4">
                            {onBack && (
                                <Button variant="ghost" size="sm" onClick={onBack}>
                                    <ArrowLeft className="w-4 h-4 mr-2" />
                                    {t("case.back")}
                                </Button>
                            )}
                        </div>
                    )}
                    <div className="md:hidden">
                        <Button
                            className="mb-2"
                            variant="outline"
                            size="sm"
                            onClick={onOpenCustomerPanel}
                        >
                            {t("case.panel.details_panel")}
                        </Button>
                    </div>
                </div>
            </div>
        </div>
    );
});

CaseHeader.displayName = 'CaseHeader';


const OfficerItem = memo(({
    officer,
    onSelectOfficer,
    handleDispatch,
    unitStatus,
    handleCancel,
    canCancel,
    caseStatus,
    schedule,
    canManageSla,
    slaPending,
    onSlaToggle,
}: {
    officer: UnitWithSop;
    onSelectOfficer: (officer: UnitWithSop) => void;
    handleDispatch: (officer: UnitWithSop, setDisableButton: React.Dispatch<React.SetStateAction<boolean>>) => void;
    handleCancel: (officer: UnitWithSop) => void;
    unitStatus: CaseStatusInterface[]
    canCancel: boolean,
    caseStatus: string,
    schedule: schedule
    /** SLA pause / resume (optional: other render paths stay read-only). */
    canManageSla?: boolean,
    slaPending?: boolean,
    onSlaToggle?: (officer: UnitWithSop, next: SlaPauseResumeAction) => void
}) => {
    const [disableButton, setDisableButton] = useState<boolean>(false);
    const hasAction = officer.Sop?.nextStage?.nodeId && officer.Sop?.nextStage?.data?.data?.config?.action;
    useEffect(() => {
        setDisableButton(false);
    }, [officer.Sop?.nextStage?.nodeId]);
    const { t, language } = useTranslation();
    const permissions = usePermissions();
    const scheduleDisable = schedule.isSchedule && (schedule.scheduleDate ?
        getDaysDifference(new Date(), new Date(schedule.scheduleDate)) >= 0
        : false)
    const handleOfficerClick = useCallback(() => {
        if (permissions.hasPermission("case.view_timeline")) {
            onSelectOfficer(officer);
        }
    }, [permissions, officer, onSelectOfficer]);

    // The SAME label the assignment table renders - person name first, unit id in
    // parentheses (resolveOfficerLabel). The two surfaces used to name the same
    // officer differently, which is what made the assignment list read as an ID.
    const identity = resolveOfficerLabel({
        personName: `${officer.unit.firstName ?? ""} ${officer.unit.lastName ?? ""}`.trim(),
        username: officer.unit.username,
        unitId: officer.unit.unitId
    })
    // The chip carries only a compact state + button; the unit's full SOP (with
    // the Option D pause labels and breakdown) lives in OfficerDataModal. When
    // paused, the chip shows the SAME "Paused N" chip as the SOP (button-sized so
    // it matches the other buttons on this row) instead of the plain "SLA paused".
    const unitSla = useMemo(() => {
        // `officer.Sop` is the SOPUnit payload: its own pauseResume list is the
        // backend-scoped unit flag history (includes case-wide rows).
        const events = readPauseResumeEvents(officer.Sop?.pauseResume)
        const nowMs = Date.now()
        const summary = summarizeWindowPauses(toPauseIntervals(events), { startMs: null, endMs: nowMs, nowMs })
        return { paused: readSlaPaused(events), summary }
    }, [officer])
    const showPausedChip = unitSla.paused && unitSla.summary.pausedMs >= 1000
    const showPausedBadge = unitSla.paused && !showPausedChip

    return (
        <div
            key={officer.unit.unitId + "-" + officer.Sop.currentStage.nodeId}
            className="px-2 py-1 rounded-md bg-gray-100 dark:bg-gray-900 text-blue-700 dark:text-blue-200 text-xs font-medium"
        >
            <div className="flex items-center justify-between">
                <div className="flex items-center">
                    {getAvatarIconFromString(identity.primary, "bg-blue-600 dark:bg-blue-700 mx-1")}
                    <span className="ml-2 cursor-pointer" onClick={handleOfficerClick}>
                        {identity.label}
                    </span>
                    {showPausedChip && (
                        <span className="ml-2 inline-flex">
                            <SlaPauseBreakdown
                                size="xxs"
                                label={t("case.sla.paused_duration", { duration: formatTimeDifference(unitSla.summary.pausedMs, language) })}
                                intervals={unitSla.summary.intervals}
                            />
                        </span>
                    )}
                    {showPausedBadge && (
                        <span className="ml-2 inline-flex items-center gap-1 rounded-full border border-amber-300 bg-amber-50 px-1.5 py-0.5 text-[10px] font-semibold text-amber-800 dark:border-amber-700 dark:bg-amber-900/30 dark:text-amber-200">
                            <span aria-hidden="true">⏸</span>
                            {t("case.sla.status.paused")}
                        </span>
                    )}
                </div>
                {permissions.hasPermission("case.assign") &&
                    <div className="flex items-center justify-end">
                        <Button
                            onClick={async () => {
                                if (hasAction) {
                                    handleDispatch(officer, setDisableButton);
                                }
                            }}
                            size="xxs"
                            className={`mx-1 ${!hasAction ? 'cursor-default' : ''}`}
                            variant="success"
                            disabled={disableButton || !hasAction || cancelAndCloseStatus.includes(caseStatus) || (caseStatus != AcknowledgedStatus && scheduleDisable)}
                        >
                            {unitStatus.find((item) =>
                                officer?.Sop?.nextStage?.data?.data?.config?.action === item.statusId
                            )?.[language === "th" ? "th" : "en"] || t("case.assign_officer_modal.end_of_action")}
                        </Button>
                        {canManageSla && onSlaToggle && (
                            <span className="ml-1">
                                <SlaPauseToggleButton
                                    paused={unitSla.paused}
                                    pending={Boolean(slaPending)}
                                    targetLabel={identity.label}
                                    size="xxs"
                                    onConfirm={(next) => onSlaToggle(officer, next)}
                                />
                            </span>
                        )}
                        {canCancel && <Button
                            className="ml-2"
                            title="Remove"
                            variant="outline-no-transparent"
                            size="xxs"
                            onClick={() => handleCancel(officer)}
                        >
                            {t("case.display.cancel")}
                        </Button>}
                    </div>
                }
            </div>
        </div>
    );
});
OfficerItem.displayName = 'OfficerItem';


const AssignedOfficers = memo(({
    SopUnit,
    onSelectOfficer,
    handleDispatch,
    unitStatus,
    handleCancel,
    canCancel,
    caseStatus,
    schedule,
    canManageSla,
    slaPendingKey,
    onSlaToggle
}: {
    SopUnit: UnitWithSop[] | null;
    onSelectOfficer: (officer: UnitWithSop) => void;
    onRemoveOfficer: (officer: UnitWithSop) => void;
    handleDispatch: (officer: UnitWithSop, setDisableButton: React.Dispatch<React.SetStateAction<boolean>>) => void;
    handleCancel: (officer: UnitWithSop) => void;
    unitStatus: CaseStatusInterface[];
    canCancel: boolean;
    caseStatus: string;
    schedule: schedule;
    /** SLA pause / resume (optional). */
    canManageSla?: boolean;
    slaPendingKey?: string | null;
    onSlaToggle?: (officer: UnitWithSop, next: SlaPauseResumeAction) => void;
}) => {
    const { t } = useTranslation();
    if (!SopUnit?.length) return null;
    // const { t } = useTranslation();
    return (
        <div className="mb-4 gap-2 flex flex-wrap items-center">
            <div className="mb-2">
                <span className="font-medium text-gray-700 dark:text-gray-200 text-sm">
                    {t("case.display.Assigned Officer" + (SopUnit.length > 1 ? "s" : ""))}:
                </span>
            </div>
            {SopUnit.map(officer => (
                <OfficerItem
                    key={officer.unit.unitId + "-" + officer.Sop.currentStage.caseId}
                    officer={officer}
                    onSelectOfficer={onSelectOfficer}
                    handleDispatch={handleDispatch}
                    unitStatus={unitStatus}
                    handleCancel={handleCancel}
                    canCancel={canCancel}
                    caseStatus={caseStatus}
                    schedule={schedule}
                    canManageSla={canManageSla}
                    slaPending={slaPendingKey === officer.unit.unitId}
                    onSlaToggle={onSlaToggle}
                />
            ))}
        </div>
    );
});
AssignedOfficers.displayName = 'AssignedOfficers';


export default function CaseDetailView({ onBack, caseData, disablePageMeta = false, isSubCase = false, isScheduleDate = false }: { onBack?: () => void, caseData?: CaseEntity, disablePageMeta?: boolean, isSubCase?: boolean, isScheduleDate?: boolean }) {
    const permissions = usePermissions();
    const caseStatus = JSON.parse(localStorage.getItem("caseStatus") ?? "[]") as CaseStatusInterface[]
    const navigate = useNavigate()
    // Read before `handleBack` so the callback can depend on it: the case screen is reached from
    // several places, and only one of them wants Back to return to the previous entry.
    const [searchParams] = useSearchParams();
    const handleBack = useCallback(() => {
        if (onBack) {
            onBack();
            return;
        }
        // Arrived from Message History: its folder, page and open message live in ITS url, so one
        // step back restores the conversation exactly. Every other entry point keeps going to the
        // case assignment list.
        if (readCaseBackTarget(searchParams.toString()) === "history") {
            navigate(-1);
            return;
        }
        navigate('/cms/case/assignment');
    }, [onBack, navigate, searchParams]);

    const fileInputRef = useRef<HTMLInputElement>(null);
    const handleButtonClick = () => {
        fileInputRef.current?.click();
    };
    const [showCloseCaseModal, setShowCloseCaseModal] = useState<boolean>(false)
    const [showCancelUnitModal, setShowCancelUnitModal] = useState<boolean>(false)
    const [isSaving, setIsSaving] = useState<boolean>(false)
    const [showCancelCaseModal, setShowCancelCaseModal] = useState<boolean>(false)
    const [unitToCancel, setUnitToCancel] = useState<UnitWithSop | null>(null);
    // Assign / remove requested from the staff card on the map.
    const [mapStaffAction, setMapStaffAction] = useState<MapStaffAction | null>(null);
    // Full case record, opened from the staff card on the map.
    const [showCaseDetailsModal, setShowCaseDetailsModal] = useState<boolean>(false);
    // Scoped per unit rather than a widget-wide flag, so an in-flight request
    // disables only the affected card instead of freezing the whole map.
    const [submittingUnitId, setSubmittingUnitId] = useState<string | null>(null);
    const { caseId: paramCaseId } = useParams<{ caseId: string }>();
    // Mention deep-link target: /case/:caseId?commentId=<id> opens the
    // comment section and scrolls to that exact comment.
    // (`searchParams` itself is declared above, beside handleBack, which depends on it.)
    const highlightCommentId = searchParams.get("commentId") ?? undefined;
    // eslint-disable-next-line react-hooks/exhaustive-deps
    const initialCaseData: CaseEntity | undefined = caseData || (paramCaseId ? { caseId: paramCaseId } as CaseEntity : undefined);
    const [caseState, setCaseState] = useState<CaseDetails | undefined>(undefined);
    // The org's assignment-mode choice for THIS case's sub-type (Plan 2, decisions
    // A3/A4). A projection of the settings document the case screens already read, so
    // it costs no extra request; an unknown sub-type id stays silent instead of
    // claiming the org never configured anything.
    const { resolve: resolveAssignmentMode } = useOrgAssignmentMode();
    const assignmentChoiceForCase = resolveAssignmentMode(caseState?.caseType?.sTypeId ?? "");
    const [showAssignModal, setShowAssignModal] = useState(false);
    // Read-only email history for this case, opened from the button beside "Assign Officer".
    const [showMessageHistory, setShowMessageHistory] = useState(false);
    // The shared Send Email drawer, opened from the case card's Send Email trigger.
    const [showSendEmail, setShowSendEmail] = useState(false);
    const [showCreateSupCase, setShowCreateSupCase] = useState(false);
    const [editFormData, setEditFormData] = useState<boolean>(false);
    const [assignedOfficers, setAssignedOfficers] = useState<Unit[]>([]);
    const [showOfficersData, setShowOFFicersData] = useState<UnitWithSop | null>(null);
    /**
     * Per-unit SOP, keyed by unitId.
     *
     * Only this map is stateful. The LIST of officers on the case is never copied
     * into state - it is read from the SOP on every render (`assignedUnits`
     * below) - because a copy is what kept a cancelled officer's chip on screen:
     * the effect that maintained it only overwrote the copy while `unitLists` was
     * truthy, so "the last officer was removed" (an absent or empty field) could
     * not clear it, and only a page reload did.
     *
     * The map itself is unavoidable: the per-unit next stage the officer's action
     * button reads is not part of `unitLists` and comes from a second lookup.
     */
    const [unitSopById, setUnitSopById] = useState<Record<string, CaseSop>>({});
    const [isCustomerPanelOpen, setIsCustomerPanelOpen] = useState(false);
    const [showPreviewData, setShowPreviewData] = useState(false);
    const [listCustomerData, setListCustomerData] = useState<Customer[]>([])
    const [isInitialized, setIsInitialized] = useState(false);
    const { onMessage, isConnected, connectionState, websocket } = useWebSocket()
    const { t, language } = useTranslation();
    const closeCaseOption = useMemo(() =>
        JSON.parse(localStorage.getItem("caseResultsList") ?? "[]") as caseResults[], []
    );
    /**
     * The result type the user picked, resolved to the id the server wants.
     *
     * `caseState.resultId` holds a result's DISPLAY NAME, not its id: the select's
     * options are the localized names and the value is seeded from the SOP by
     * matching ids on the way in. Every close/cancel request therefore has to turn
     * that name back into a `resId`, and this memo is the ONE place that happens -
     * the Close button and both handlers read it, so they cannot disagree about
     * whether a result has been chosen.
     */
    const selectedResId = useMemo(() => {
        const selectedName = caseState?.resultId;
        if (!selectedName) {
            return undefined;
        }
        return closeCaseOption.find(item => item[language === "th" ? "th" : "en"] === selectedName)?.resId;
    }, [caseState?.resultId, closeCaseOption, language]);
    const { toasts, addToast, removeToast } = useToast();
    const [disableButton, setDisableButton] = useState<boolean>(false);
    const [disableCloseCancelForm, setDisableCloseCancelForm] = useState<boolean>(false);
    /**
     * Attachment the user asked to remove, held until the confirmation dialog is confirmed.
     * Storing the file (not the index) means a state change while the dialog is open cannot
     * redirect the delete at a neighbouring row.
     */
    const [filePendingDelete, setFilePendingDelete] = useState<FileItem | null>(null);
    const [isDeletingFile, setIsDeletingFile] = useState<boolean>(false);
    const caseTypeSupTypeData = useMemo(() =>
        JSON.parse(localStorage.getItem("caseTypeSubType") ?? "[]") as CaseTypeSubType[], []
    );

    const areaList = useMemo(() =>
        JSON.parse(localStorage.getItem("area") ?? "[]") as Area[], []
    );

    const profile = useMemo(() =>
        JSON.parse(localStorage.getItem("profile") ?? "{}"), []
    );

    const { data: sopData, isError, isLoading, refetch } = useGetCaseSopQuery(
        { caseId: initialCaseData?.caseId || "" },
        {
            refetchOnMountOrArgChange: true,
            skip: !initialCaseData?.caseId
        }
    );
    /**
     * The officers on this case - the ONE definition, read straight from the SOP.
     *
     * Nothing copies this into state. `readAssignedUnits` normalises the absent /
     * null / empty forms to `[]`, so "the last officer was cancelled" is a real,
     * final answer instead of a value that fails a truthiness check and leaves a
     * stale name on screen. See the note on `unitSopById` above.
     */
    const assignedUnits = useMemo(
        () => readAssignedUnits(sopData?.data?.unitLists),
        [sopData?.data?.unitLists]
    );


    // Close is allowed when the case is already at a close-ready status, or when
    // the SOP's next step will move it to "closed" (S007) - the latter lets
    // workflows with non-standard status ids still close from the UI.
    const isCloseStage = useMemo(() => {
        const nextStateAction = sopData?.data?.nextStage?.data?.data?.config?.action;
        return RequestCloesStage.includes(caseState?.status ?? "")
            || nextStateAction === closeStatus;
    }, [sopData?.data?.nextStage, caseState?.status]);
    const [delFileApi] = useDeleteFileMutationMutation();
    const [updateCase] = usePatchUpdateCaseMutation();
    const [postDispatch] = usePostDispacthMutationMutation();
    const [postCancelCase] = usePostCancelCaseMutationMutation();
    const [postCancelUnit] = usePostCancelUnitMutationMutation();
    const [getCustomerByPhone] = useLazyGetCustommerByPhoneNoQuery();
    const [getSopUnit] = useLazyGetSopUnitQuery();
    const [refetchTriggerUnit, setRefetchTriggerUnit] = useState(Boolean);
    /**
     * Whether this viewer may edit the case's phone number.
     *
     * The number in form state is whatever the backend sent. For a viewer without the permission
     * that is the redaction (`******5678`), which fails the submission format check and blocks
     * every save behind a field they cannot correct — see `CaseValidationOptions.canViewPhoneNo`.
     */
    const { canViewCaseField, canViewField } = usePiiMasker();
    const canEditCasePhone = canEditCasePhoneNo(canViewCaseField, canViewField);
    const canCancelUnit = sopData?.data?.dispatchStage?.data?.data?.config?.action === sopData?.data?.currentStage?.data?.data?.config?.action
    useEffect(() => {
        if (!isInitialized) {
            const customerList = JSON.parse(localStorage.getItem("customer_data") ?? "[]") as Customer[];
            setListCustomerData(customerList);
            setIsInitialized(true);
        }
    }, [isInitialized]);

    const updateCaseState = useCallback((updates: Partial<CaseDetails>) => {
        setCaseState(prev => prev ? { ...prev, ...updates } : prev);
    }, [setCaseState]);

    useEffect(() => {
        const listener = onMessage((message) => {
            try {
                if (message?.data) {
                    const data = message.data;
                    if (data.EVENT === "CASE-UPDATE") {
                        (async () => {
                            const caseIdFromUrl = data.redirectUrl.split('/case/')[1];
                            if (caseIdFromUrl && caseState?.workOrderNummber === caseIdFromUrl) {
                                await refetch();
                            }
                        })();
                    } else if (data?.EVENT === "CASE-STATUS-UPDATE") {
                        (async () => {
                            if (data?.additionalJson?.caseId && caseState?.workOrderNummber === data?.additionalJson?.caseId) {
                                await refetch();
                            }
                        })();
                    }
                }
            } catch (error) {
                console.error("Error processing WebSocket message:", error);
            }
        });

        return () => {
            listener();
        };

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [onMessage, websocket, connectionState, isConnected, caseState]);


    const triggerRefetchUnit = useCallback(async () => {
        const result = await refetch();
        setRefetchTriggerUnit(prev => !prev);
        return result;
    }, [refetch]);

    /**
     * SLA pause / resume: one hook owns the payload, the per-scope pending flag
     * and the refresh of BOTH the case SOP and every per-unit SOP (the per-unit
     * SOPs live in state fetched by hand, so invalidating "Dispatch" alone does
     * not refetch them). The refresh runs in `finally` for every outcome.
     */
    const { pendingKey: slaPendingKey, toggle: toggleSla } = useCaseSlaPauseResume({
        caseId: initialCaseData?.caseId ?? "",
        onChanged: async () => {
            await refetch();
            await triggerRefetchUnit();
        }
    });
    // `t` and `addToast` are rebuilt on every render (useTranslation/useToast);
    // holding them in refs keeps `handleSlaToggle` stable so the memoised chips
    // do not re-render just because a parent render happened.
    const slaTranslateRef = useRef(t);
    slaTranslateRef.current = t;
    const slaAddToastRef = useRef(addToast);
    slaAddToastRef.current = addToast;
    const handleSlaToggle = useCallback(
        async (scope: SlaScope, next: SlaPauseResumeAction, targetLabel: string) => {
            const result = await toggleSla(scope, next);
            if (!result.ok && result.reason === "busy") {
                return;
            }
            const toast = formatSlaToggleToast(result, slaTranslateRef.current, targetLabel);
            slaAddToastRef.current(toast.type, toast.message);
        },
        [toggleSla]
    );

    // SOPCase.pauseResume is the CASE flag history (every case/unit action updates
    // the case flag per the backend process) — newest row decides, no unit-id filter.
    const slaCasePauseState = useMemo(
        () => readSlaPauseState(readPauseResumeEvents(sopData?.data?.pauseResume)),
        [sopData?.data?.pauseResume]
    );
    const slaCaseTargetLabel = t("case.sla.target.case", {
        caseId: sopData?.data?.caseId || initialCaseData?.caseId || ""
    });
    const slaCanManage = permissions.hasPermission(SLA_PAUSE_PERMISSION) && canToggleSlaOnCase(sopData?.data);
    const slaCaseControls: SlaPauseControls = {
        canManage: slaCanManage,
        pending: slaPendingKey === "case",
        paused: slaCasePauseState.paused,
        pausedOwner: slaCasePauseState.owner,
        pausedSinceMs: slaCasePauseState.sinceMs,
        targetLabel: slaCaseTargetLabel,
        onToggle: (next) => {
            void handleSlaToggle({}, next, slaCaseTargetLabel);
        }
    };
    const slaUnitTargetLabel = useCallback((officer: UnitWithSop): string =>
        resolveOfficerLabel({
            personName: `${officer.unit.firstName ?? ""} ${officer.unit.lastName ?? ""}`.trim(),
            username: officer.unit.username,
            unitId: officer.unit.unitId
        }).label, []);
    const handleOfficerSlaToggle = useCallback(
        (officer: UnitWithSop, next: SlaPauseResumeAction) => {
            void handleSlaToggle(
                { unitId: officer.unit.unitId },
                next,
                slaUnitTargetLabel(officer)
            );
        },
        [handleSlaToggle, slaUnitTargetLabel]
    );

    const [postUploadFile] = usePostUploadFileMutationMutation();

    const handleRusultFileChange = async (e: React.ChangeEvent<HTMLInputElement>) => {
        const files = e.target.files;

        if (!files || files.length === 0) {
            return;
        }
        const newFilesArray = Array.from(files);
        const uploadedFiles: FileItem[] = [];

        try {
            for (const file of newFilesArray) {
                try {
                    if (!validateFile(file)) {
                        addToast("error", `File "${file.name}" is too large.`)
                        continue
                    }
                    const result = await postUploadFile({
                        path: "close",
                        file: file,
                        caseId: caseState?.workOrderNummber
                    }).unwrap();

                    if (result.data) {
                        uploadedFiles.push(result.data);
                        console.log(`✅ Uploaded ${file.name}`);
                    } else {
                        console.error(`❌ Failed to upload ${file.name}`);
                        addToast?.("error", `${t("case.display.toast.upload_file_fail")}: ${file.name}`);
                    }
                } catch (error) {
                    console.error(`❌ Error uploading ${file.name}:`, error);
                    addToast?.("error", `${t("case.display.toast.upload_file_fail")}: ${file.name}`);
                }
            }

            if (uploadedFiles.length > 0) {

                // const currentFiles = prev.attachFile ?? [];

                updateCaseState({ attachFile: [...(caseState?.attachFile || []), ...uploadedFiles] })
                // addToast?.("success", t("case.display.toast.upload_file_success"));
            }
        } catch (error) {
            console.error("Error during file upload process:", error);
            addToast?.("error", t("case.display.toast.upload_file_fail"));
        } finally {
            e.target.value = '';
        }
    };


    /**
     * Fetches each assigned unit's OWN SOP, keyed by unitId.
     *
     * This is enrichment only: it never decides WHICH officers are on the case
     * (`assignedUnits` does, straight from the SOP). A unit that has left the list
     * is dropped from this map on the next run, so a cancelled officer cannot come
     * back through a cached per-unit response.
     *
     * The cleanup invalidates the run in flight: React calls it before the next
     * run, so a slow answer from an earlier list can never overwrite a newer one.
     */
    useEffect(() => {
        const caseId = initialCaseData?.caseId;
        if (!caseId || assignedUnits.length === 0) {
            // Nobody assigned: drop every per-unit SOP. Keeping them would let a
            // later assignment render a previous officer's stage.
            setUnitSopById(previous => (Object.keys(previous).length === 0 ? previous : {}));
            return;
        }

        let isCurrent = true;

        const fetchSopPerUnit = async () => {
            const entries = await Promise.all(
                assignedUnits.map(async (unit): Promise<[string, CaseSop] | null> => {
                    try {
                        const response = await getSopUnit({ caseId, unitId: unit.unitId }).unwrap();
                        return response?.data ? [unit.unitId, response.data] : null;
                    } catch (error) {
                        // One unit's SOP failing costs that unit's action button,
                        // not the whole list - `joinAssignedUnits` renders the rest.
                        console.error(`Failed to load the SOP of unit ${unit.unitId}`, error);
                        return null;
                    }
                })
            );

            if (!isCurrent) {
                return;
            }

            const nextByUnitId: Record<string, CaseSop> = {};
            for (const entry of entries) {
                if (entry) {
                    nextByUnitId[entry[0]] = entry[1];
                }
            }
            setUnitSopById(nextByUnitId);
        };

        void fetchSopPerUnit();

        return () => {
            isCurrent = false;
        };
    }, [assignedUnits, getSopUnit, refetchTriggerUnit, initialCaseData?.caseId]);

    /**
     * What the chips render: the live assigned list joined with the per-unit SOP.
     *
     * Derived, not stored - that is the fix. A cancelled unit is absent from
     * `assignedUnits`, so it cannot be drawn no matter what is still in
     * `unitSopById`.
     */
    const unitWorkOrder = useMemo<UnitWithSop[]>(
        () => joinAssignedUnits(assignedUnits, unitSopById),
        [assignedUnits, unitSopById]
    );

    const handleCancelUnitClick = useCallback((officer: UnitWithSop) => {
        setUnitToCancel(officer);
        setShowCancelUnitModal(true);
    }, []);

    /**
     * Cancels one officer's assignment. Every entry point goes through here - the
     * chip's Cancel button, the staff card on the map and the map's drag-to-assign
     * undo - so the two paths cannot drift.
     *
     * Two things matter more than the request, and both used to be wrong:
     *
     * 1. The screen is refreshed from the SERVER afterwards, whatever this client
     *    concluded. `postCancelUnit` does invalidate the "Dispatch" tag, but that
     *    only fires when the base query reports the call as fulfilled; if the
     *    envelope or the GraphQL layer turns the answer into an error, the server
     *    may still have applied the cancel and nothing refreshed - which is how a
     *    cancelled officer stayed on the case until a page reload.
     * 2. Success is read from the envelope's `status` (`readEnvelopeStatus`), not
     *    from `msg === "success"`. A response that omits or rewords `msg` is not a
     *    failed cancel, and treating it as one skipped the refresh above.
     *
     * Returns true when the cancel is believed to have gone through; the map's
     * undo popup uses it to decide whether the officer is still assigned.
     */
    const handleConfirmCancelUnit = useCallback(
        async (unit: Pick<CaseSopUnit, "unitId" | "username">): Promise<boolean> => {
            const cancelUnitJson: CancelUnit = {
                caseId: initialCaseData?.caseId ?? "",
                unitId: unit.unitId,
                unitUser: unit.username,
            };

            if (!(cancelUnitJson.caseId && cancelUnitJson.unitId && cancelUnitJson.unitUser)) {
                console.error("Cancel unit is missing its dispatch data", cancelUnitJson);
                addToast("error", t("case.display.toast.cancel_unit_fail"));
                return false;
            }

            let isCancelled = false;
            try {
                const payload = await postCancelUnit(cancelUnitJson).unwrap();
                isCancelled = readEnvelopeStatus(payload?.status) !== "failure";
                if (!isCancelled) {
                    console.error("The server rejected the unit cancel", payload);
                }
            } catch (error) {
                // The request left the browser but its answer is unusable. The
                // server may still have applied it, which is exactly why the
                // refetch below is unconditional.
                console.error("Cancel unit failed:", error);
            } finally {
                await triggerRefetchUnit();
            }

            addToast(
                isCancelled ? "success" : "error",
                t(isCancelled
                    ? "case.display.toast.cancel_unit_success"
                    : "case.display.toast.cancel_unit_fail"),
            );
            if (!isCancelled) {
                setDisableButton(false);
            }
            return isCancelled;
        },
        // eslint-disable-next-line react-hooks/exhaustive-deps
        [postCancelUnit, initialCaseData, triggerRefetchUnit],
    );

    /**
     * Closes the case with ONE dispatch PER assigned unit.
     *
     * A close event (S007) sent WITHOUT `unitId` is read by the server as "close
     * the case and drop its units": `unitLists` comes back empty and every
     * unitId readout on the case (Overview "vehicle", the Assigned Officer row,
     * the map) goes blank - which is exactly the reported symptom. The
     * transition is unit-scoped, so each assigned unit gets its own event
     * carrying that unit's own `nodeId` + action pair, built by
     * buildCloseCaseDispatches (see the CloseCaseDispatch comment).
     *
     * A unit that is not at the close stage is REPORTED, never advanced with a
     * case-level status. The one exception is a unit whose own SOP has ended on
     * the node the case is still standing on: the server gives such a unit no
     * next stage, so the builder advances it along the CASE's close edge (still
     * unit-scoped) and lists it in `viaCaseEdge`, which is reported in the toast.
     * A case with no units keeps the legacy case-level request.
     */
    const handleOnChickCloseButton = useCallback(async () => {
        const closeAction = sopData?.data?.nextStage?.data?.data?.config?.action as string | undefined
        const caseId = caseState?.workOrderNummber

        if (!caseId || !closeAction) {
            // Nothing is sent, so this must be visible: a silent return here left
            // the dispatcher staring at an unchanged case.
            console.error("Close case is missing its dispatch data", { caseId, closeAction })
            addToast("error", t("case.display.toast.missing_close_case_data"));
            return
        }
        // The server rejects a close without a result id, and the previous guard
        // reported that as "fill in every field" - which sent the dispatcher
        // looking at the address form instead of at the result selector.
        if (!selectedResId) {
            console.error("Close case has no result selected", { caseId, closeAction, resultId: caseState?.resultId })
            addToast("error", t("case.display.toast.missing_close_case_result"));
            return
        }

        setDisableButton(true)
        const units = sopData?.data?.unitLists ?? []
        const nameByUnitId = new Map(units.map(unit => [unit.unitId, unit.username || unit.unitId]))

        try {
            // No units assigned: the legacy case-level close, unchanged.
            if (units.length === 0) {
                const payload = await postDispatch({ caseId, status: closeAction, resId: selectedResId, resDetail: caseState?.resultDetail }).unwrap()
                if (payload.msg?.toLocaleLowerCase() !== "success") {
                    throw new Error(payload.msg)
                }
                dispatchUpdateLocate({ caseId, status: closeAction, resId: selectedResId, resDetail: caseState?.resultDetail })
                setCaseState(prev => (prev ? { ...prev, status: closeAction } : prev))
                addToast("success", t("case.display.toast.close_case_success"));
                return
            }

            // One SOP per assigned unit. The unitWorkOrder fan-out above drops a
            // unit whose per-unit lookup failed, so a missing entry is fetched
            // here rather than silently skipped - a unit left behind is the bug.
            const sopByUnitId = new Map<string, CaseSop | undefined>()
            for (const unit of units) {
                const cached = unitWorkOrder.find(item => item.unit.unitId === unit.unitId)?.Sop
                if (cached) {
                    sopByUnitId.set(unit.unitId, cached)
                    continue
                }
                try {
                    const response = await getSopUnit({ caseId, unitId: unit.unitId }).unwrap()
                    sopByUnitId.set(unit.unitId, response?.data ?? undefined)
                } catch (error) {
                    // Reported by the builder as a skipped unit; the rest still close.
                    console.error(`Failed to load the SOP of unit ${unit.unitId}`, error)
                    sopByUnitId.set(unit.unitId, undefined)
                }
            }

            const { dispatches, skipped, viaCaseEdge } = buildCloseCaseDispatches({
                caseId,
                resId: selectedResId,
                resDetail: caseState?.resultDetail,
                closeAction,
                units,
                sopByUnitId,
                caseCurrentNodeId: sopData?.data?.currentStage?.nodeId,
                caseCloseNodeId: sopData?.data?.nextStage?.nodeId
            })

            // Sequential, like every other multi-officer dispatch: the backend
            // applies SOP stages one at a time.
            const failedUnitNames: string[] = []
            const failedUnitIds = new Set<string>()
            for (const dispatch of dispatches) {
                try {
                    const payload = await postDispatch(dispatch).unwrap()
                    if (payload.msg?.toLocaleLowerCase() !== "success") {
                        throw new Error(payload.msg)
                    }
                } catch (error) {
                    console.error(`Failed to close the case for unit ${dispatch.unitId}`, error)
                    failedUnitIds.add(dispatch.unitId)
                    failedUnitNames.push(nameByUnitId.get(dispatch.unitId) ?? dispatch.unitId)
                }
            }

            const closedCount = dispatches.length - failedUnitNames.length
            if (closedCount > 0) {
                dispatchUpdateLocate({ caseId, status: closeAction, resId: selectedResId, resDetail: caseState?.resultDetail })
                setCaseState(prev => (prev ? { ...prev, status: closeAction } : prev))
            }

            const notClosed = [...failedUnitNames, ...skipped.map(item => item.unitName)]
            const closedOnCaseEdge = viaCaseEdge
                .filter(item => !failedUnitIds.has(item.unitId))
                .map(item => item.unitName)

            if (closedCount === 0) {
                addToast("error", notClosed.length > 0
                    ? `${t("case.display.toast.close_case_fail")}: ${notClosed.join(", ")}`
                    : t("case.display.toast.close_case_fail"));
            } else if (notClosed.length > 0) {
                addToast("error", `${t("case.display.toast.close_case_fail")}: ${notClosed.join(", ")}`);
            } else if (closedOnCaseEdge.length > 0) {
                // Visible on purpose: these units were advanced along the CASE's
                // close edge because the server exposed no next stage on their own
                // SOP. Silently treating that as an ordinary close would hide the
                // backend gap that caused it.
                addToast("success", `${t("case.display.toast.close_case_success")} - ${t("case.display.toast.close_case_via_case_stage")}: ${closedOnCaseEdge.join(", ")}`);
            } else {
                addToast("success", t("case.display.toast.close_case_success"));
            }
        } catch (error) {
            addToast("error", t("case.display.toast.close_case_fail") + ` ${error}`);
        } finally {
            // Unconditional, whatever this client made of the answers above: the
            // server may have applied events this browser could not read back.
            await refetch();
            setDisableButton(false);
        }

    }, [postDispatch, caseState, sopData, unitWorkOrder, getSopUnit, selectedResId, refetch, addToast, t])

    const handleConfirmCancelCase = useCallback(async () => {
        // Same derivation as the close handler: one lookup of "which result is
        // selected", not a second copy that can drift from it.
        const canceljson = {
            caseId: caseState?.workOrderNummber,
            resId: selectedResId,
            resDetail: caseState?.resultDetail
        } as CancelCase;
        try {
            if (!canceljson ||
                !canceljson.caseId ||
                canceljson.resId === undefined ||
                Object.keys(canceljson).length === 0) {
                console.log(canceljson)
                throw t("case.display.toast.missing_close_case_result");
            }
            const payload = await postCancelCase(canceljson).unwrap();
            if (payload.msg?.toLocaleLowerCase() !== "success") {
                throw Error
            }
            addToast("success", t("case.display.toast.cancel_case_success"));
            removeCaseFromLocalStore(canceljson.caseId)
            // navigate(-1)
        } catch (error) {
            addToast("error", t("case.display.toast.cancel_case_fail") + ` ${error}`);
            setDisableButton(false);
        }

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [postCancelCase, caseData, caseState, selectedResId])


    useEffect(() => {
        if (sopData?.data && areaList.length > 0 && caseTypeSupTypeData.length > 0) {
            const utcTimestamp: string | undefined = sopData.data?.createdAt;
            const area = areaList.find((items) =>
                sopData?.data?.provId === items.provId &&
                sopData?.data?.distId === items.distId &&
                sopData?.data?.countryId === items.countryId
            );

            const initialCaseTypeData = findCaseTypeSubTypeByTypeIdSubTypeId(
                caseTypeSupTypeData,
                sopData.data.caseTypeId,
                sopData.data.caseSTypeId
            ) ?? {} as CaseTypeSubType;

            const initialMergedCaseType = mergeCaseTypeAndSubType(initialCaseTypeData, language);
            const newCaseState: CaseDetails = {
                location: sopData.data?.caseLocAddr || "",
                caseLat: sopData.data?.caseLat || "",
                caseLon: sopData.data?.caseLon || "",
                date: utcTimestamp ? getLocalISOString(utcTimestamp) : "",
                caseType: {
                    ...initialCaseTypeData,
                    caseType: initialMergedCaseType,
                    formField: sopData.data?.formAnswer || {} as FormFieldWithNode,
                },
                priority: sopData.data?.priority || 0,
                description: sopData.data?.caseDetail || "",
                workOrderNummber: sopData.data?.caseId || "",
                workOrderRef: sopData.data?.referCaseId || "",
                iotDevice: sopData.data?.deviceId || "",
                iotDate: getLocalISOString(sopData.data?.startedDate) || "",
                area: area,
                source: {
                    id: sopData?.data?.source || "",
                    name: source.find((items) => items.id === sopData?.data?.source)?.name || ""
                },
                status: sopData.data?.statusId || "",
                lastUpdate: sopData.data?.updatedAt,
                updateBy: sopData.data?.updatedBy,
                attachFile: sopData.data?.attachments as FileItem[],
                attachFileResult: [] as File[],
                requireSchedule: sopData.data?.scheduleFlag || false,
                scheduleDate: sopData.data?.scheduleDate || "",
                deviceMetaData: sopData.data.deviceMetaData,
                resultDetail: sopData.data.resDetail,
                sopMetaData: sopData.data.sop_metadata,
                resultId: closeCaseOption.find(result => {
                    if (sopData.data?.resId === result.resId) return result
                })?.[language == "th" ? "th" : "en"]
            } as CaseDetails;
            setDisableCloseCancelForm(cancelAndCloseStatus.includes(sopData.data.statusId))
            setCaseState(newCaseState);
        }
        else if (isSubCase) {
            const newCaseState: CaseDetails = {
                workOrderNummber: initialCaseData?.caseId || "",
                workOrderRef: initialCaseData?.referCaseId || "",
            } as CaseDetails;
            setCaseState(newCaseState);
        }

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [sopData?.data, areaList.length, caseTypeSupTypeData, isSubCase, language]);


    useEffect(() => {
        if (sopData?.data) {
            // sopData.data.customerId is the server's authoritative link - prefer it over
            // a phone-number match in the (stale, localStorage-cached) listCustomerData,
            // which can point at a different customer who happens to share that number.
            const linkedId = sopData?.data?.customerId ? String(sopData.data.customerId) : undefined;
            const result = linkedId
                ? listCustomerData.find(items => String(items.id) === linkedId)
                : listCustomerData.find(items => items.mobileNo === sopData?.data?.phoneNo);
            const customerData = result ? {
                ...result,
                name: `${result.firstName} ${result.lastName}`,
                contractMethod: {
                    id: sopData?.data?.source || "",
                    name: source.find((items) => items.id === sopData?.data?.source)?.name || ""
                }
            } as Custommer : {
                id: linkedId,
                mobileNo: sopData?.data?.phoneNo,
            } as Custommer;
            setCaseState(prev => prev ? {
                ...prev,
                customerData: customerData,
                status: prev.status || "",
            } as CaseDetails : prev);
        }

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [listCustomerData.length, sopData?.data]);


    /**
     * Opens the confirmation dialog for an attachment.
     *
     * Nothing is sent from here. Deleting removes the file from storage AND unlinks it from the
     * case record on the server, so a stray click on the small remove button must not be enough
     * to do it.
     */
    const handleRequestRemoveFile = useCallback((index: number) => {
        const candidate = caseState?.attachFile?.[index];
        if (!candidate) {
            return;
        }
        // A not-yet-uploaded `File` never reached the server, so there is nothing to confirm and
        // nothing to delete remotely - dropping it from the form is the whole operation.
        if (!isAttachment(candidate)) {
            setCaseState(prev => prev ? {
                ...prev,
                attachFile: (prev.attachFile ?? []).filter((_file, i) => i !== index),
            } : prev);
            return;
        }
        setFilePendingDelete(candidate);
    }, [caseState?.attachFile]);

    /**
     * Deletes the attachment held by the confirmation dialog.
     *
     * Two rules this handler exists to enforce:
     *
     *  1. Success comes from the envelope (`readDeleteOutcome`), never from the presence of a
     *     payload. `normalizeToApiResponse` coerces `data` to `[]`, so `result.data` is truthy
     *     even for a rejected request - the previous version of this handler read that as success
     *     and dropped the row from the screen.
     *  2. The SOP is refetched afterwards, unconditionally. `DeleteFileCMS` unlinks the attachment
     *     from the case record, so the SOP is the authority on what remains; and `handleSaveChanges`
     *     submits `sopData.data.attachments` (not `caseState.attachFile`), so a local-only removal
     *     would be silently undone by the next save. The `finally` keeps that refresh independent
     *     of how this client happened to read the response.
     */
    const handleConfirmRemoveFile = useCallback(async () => {
        const pending = filePendingDelete;
        if (!pending || !isAttachment(pending)) {
            setFilePendingDelete(null);
            return;
        }

        const body = buildAttachmentDeleteBody(pending, caseState?.workOrderNummber || "");
        setIsDeletingFile(true);
        let succeeded = false;
        try {
            try {
                const payload = await delFileApi(body).unwrap();
                succeeded = readDeleteOutcome(payload);
            } catch (error) {
                console.error(`Failed to delete ${pending.attName}:`, error);
            }
            if (succeeded) {
                // Drop the row from the only copy that actually holds it.
                //
                // `caseState.attachFile` is a MIRROR of `sopData.data.attachments`, but an
                // upload does not go through the SOP query (the upload mutation invalidates the
                // "Files" tag, not "Dispatch"), so a just-uploaded attachment exists ONLY in this
                // local array while `sopData.data.attachments` still holds the pre-upload value.
                // After the delete the refetch comes back with `attachments: null` - deep-equal to
                // that pre-upload value - and RTK Query's structural sharing keeps the SAME
                // `data` reference, so the case-rebuild effect (whose only data dependency is
                // `sopData?.data`) never re-runs. Relying on the refetch alone therefore leaves
                // the deleted card on screen until the page is reloaded.
                //
                // This is not an optimistic guess: it runs only after the server confirmed the
                // unlink, and any later SOP read returns the attachment-free record, so the
                // rebuild effect can only agree with it.
                setCaseState(prev => prev ? {
                    ...prev,
                    attachFile: (prev.attachFile ?? []).filter(
                        (file) => !(isAttachment(file) && file.attId === pending.attId)
                    ),
                } : prev);
            }
            addToast(
                succeeded ? "success" : "error",
                t(succeeded
                    ? "case.display.toast.delete_file_success"
                    : "case.display.toast.delete_file_fail")
            );
        } finally {
            setIsDeletingFile(false);
            setFilePendingDelete(null);
            // The refresh is unconditional, but its OWN failure must not escape: `onConfirm` calls
            // this without awaiting it, so a rejected refetch would surface as an unhandled
            // promise rejection. The delete already reported its own outcome, and the next SOP
            // load reconciles the list anyway.
            try {
                await refetch();
            } catch (refreshError) {
                console.error("Failed to refresh the case after deleting an attachment:", refreshError);
            }
        }

    }, [filePendingDelete, caseState?.workOrderNummber, delFileApi, addToast, t, refetch]);

    /**
     * Deleting an attachment is allowed only while the case is still open: the result block that
     * carries close/cancel evidence disappears at a terminal status, and editing evidence after
     * the case is closed is not a supported action.
     */
    const canDeleteAttachments =
        permissions.hasPermission("case.attach_file") && !disableCloseCancelForm && !isDeletingFile;

    const pendingDeleteName = filePendingDelete
        ? (isAttachment(filePendingDelete) ? filePendingDelete.attName : filePendingDelete.name)
        : "";

    const handleSelectOfficer = useCallback((selectedOfficer: UnitWithSop) => {
        setShowOFFicersData(prev => (prev?.unit.unitId === selectedOfficer.unit.unitId ? null : selectedOfficer));
    }, []);

    const handleRemoveOfficer = useCallback((officerToRemove: UnitWithSop) => {
        setAssignedOfficers(prev => prev.filter(o => o.unitId !== officerToRemove.unit.unitId));
        if (showOfficersData?.unit.unitId === officerToRemove.unit.unitId) {
            setShowOFFicersData(null);
        }
    }, [showOfficersData?.unit.unitId]);




    // const handleFileChangeToServer = async (
    //     newFiles: FileItem[],
    //     oldFiles: FileItem[],
    //     caseId: string
    // ) => {
    //     const results: any[] = [];
    //     const oldAttachments = oldFiles.filter(isAttachment);
    //     const newAttachments = newFiles.filter(isAttachment);

    //     const attachmentsToDelete = oldAttachments.filter(
    //         oldFile => !newAttachments.some(newFile => newFile.attId === oldFile.attId)
    //     );

    //     for (const fileToDelete of attachmentsToDelete) {
    //         try {
    //             const result = await delFileApi({
    //                 attId: fileToDelete.attId,
    //                 caseId: caseId,
    //                 filename: fileToDelete.attName,
    //                 path: "case"
    //             });

    //             if (!result?.data) {
    //                 console.error(`❌ Failed to delete ${fileToDelete.attName}`);
    //                 continue;
    //             }

    //             console.log(`✅ Deleted ${fileToDelete.attName}`);
    //         } catch (error) {
    //             console.error(`❌ Error deleting ${fileToDelete.attName}:`, error);
    //         }
    //     }

    //     const newFilesToUpload = newFiles.filter((file): file is File => !isAttachment(file));

    //     for (const file of newFilesToUpload) {
    //         try {
    //             const result = await postUploadFile({
    //                 path: "case",
    //                 file,
    //                 caseId: caseId
    //             }).unwrap();

    //             if (result.data) {
    //                 results.push(result.data);
    //                 console.log(`✅ Uploaded ${file.name}`);
    //             } else {
    //                 console.error(`❌ Failed to upload ${file.name}`);
    //             }
    //         } catch (error) {
    //             console.error(`❌ Error uploading ${file.name}:`, error);
    //         }
    //     }

    //     return results;
    // };

    const handleSaveChanges = useCallback(async () => {
        setShowPreviewData(false)
        setIsSaving(true)
        // Fall back to the server's last-known link (sopData.data.customerId) rather than
        // null when the form's customerData.id is unset - there's no explicit "unlink"
        // action yet, so an absent id here must never be read as an intentional detach.
        let customerId: string | number | null = caseState?.customerData?.id || sopData?.data?.customerId || null;

        // Only fall back to a phone-number lookup when no customer has been resolved yet
        // (e.g. via "Link existing customer" / "Add new customer") - otherwise a phone
        // number that legitimately belongs to someone else must not clear the linked customer.
        if (!customerId && caseState?.customerData?.mobileNo) {
            try {
                const custRes = await getCustomerByPhone({
                    id: caseState.customerData.mobileNo,
                    // phoneNo: caseState.customerData.mobileNo
                }).unwrap();

                if (custRes?.data?.id) {
                    customerId = custRes.data.id;
                }

            } catch (error) {
                console.warn("Failed to fetch customer by phone:", error);
            }
        }
        const updateJson = {
            // The SOP read model carries fields the form only DISPLAYS
            // (assignmentType/assignmentMode among them) - strip those, never write
            // them back. See src/cms/utils/caseUpdatePayload.ts for why.
            ...stripDisplayOnlyCaseFields(sopData?.data),
            caseId: caseState?.workOrderNummber,
            formData: caseState?.caseType?.formField,
            customerName: caseState?.customerData?.name,
            caseDetail: caseState?.description || "",
            caseDuration: 0,
            caseLat: caseState?.caseLat || "",
            caseLon: caseState?.caseLon || "",
            createdDate: caseState?.status === "S000" ? new Date(TodayDate()).toISOString() : undefined,
            caseSTypeId: caseState?.caseType?.sTypeId || "",
            caseTypeId: caseState?.caseType?.typeId || "",
            caseVersion: caseState?.status === "S000" ? "publish" : sopData?.data?.caseVersion,
            caselocAddr: caseState?.location || "",
            countryId: caseState?.area?.countryId || "",
            distId: caseState?.area?.distId,
            extReceive: "",
            phoneNoHide: true,
            phoneNo: caseState?.customerData?.mobileNo || "",
            priority: caseState?.caseType?.priority || 0,
            provId: caseState?.area?.provId || "",
            referCaseId: caseState?.workOrderRef || "",
            resDetail: "",
            caseSla: caseState?.caseType?.caseSla || "",
            deviceId: caseState?.iotDevice || "",
            source: caseState?.source?.id || "",
            statusId: caseState?.status === "S000" ? "S001" : sopData?.data?.statusId,
            userarrive: "",
            userclose: "",
            usercommand: caseState?.serviceCenter?.commandTh || "",
            usercreate: profile?.username || "",
            userreceive: "",
            nodeId: caseState?.caseType?.formField?.nextNodeId || "",
            wfId: caseState?.caseType?.wfId || "",
            versions: caseState?.caseType?.formField.versions || "",
            deptId: caseState?.serviceCenter?.deptId || undefined,
            commId: caseState?.serviceCenter?.commId || undefined,
            stnId: caseState?.serviceCenter?.stnId || undefined,
            scheduleFlag: caseState?.requireSchedule,
            customerId: customerId ? parseInt(String(customerId), 10) : null,
        } as CreateCase;

        try {

            // await handleFileChangeToServer(caseState?.attachFile || [], sopData?.data?.attachments || [], caseState?.workOrderNummber || "");
            await updateCase({ caseId: caseState?.workOrderNummber || "", updateCase: updateJson }).unwrap();
            updateCaseInLocalStorage(updateJson, updateJson.caseId);
            if (caseState?.status === "S000") {
                setCaseState(prev => prev ? { ...prev, status: "S001" } : prev);
                if (caseState?.workOrderNummber) navigate("/cms/case/" + caseState?.workOrderNummber);
            }

            addToast("success", t("case.display.toast.save_change_sucess"));
            // eslint-disable-next-line @typescript-eslint/no-explicit-any
        } catch (error: any) {
            console.log(error)
            addToast('error', t("case.display.toast.save_change_fail"));
        }
        setEditFormData(false);
        setIsSaving(false)

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [caseState, sopData?.data, updateCase, updateCaseInLocalStorage, profile, navigate, isScheduleDate, getCustomerByPhone]);

    const handlePreviewShow = useCallback(() => {
        const errorMessage = validateCaseForSubmission(caseState, { canViewPhoneNo: canEditCasePhone });
        if (errorMessage) {
            addToast('error', errorMessage);
            return;
        }
        setShowPreviewData(true);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [validateCaseForSubmission, caseState, canEditCasePhone]);

    const handleEditClick = useCallback(() => {
        setEditFormData(prev => !prev);
    }, []);

    const handleUnitSopDispatch = useCallback(async (officer: UnitWithSop, setDisableButton: React.Dispatch<React.SetStateAction<boolean>>) => {
        setDisableButton(true)
        const dispatchjson = {
            unitId: officer.unit.unitId,
            caseId: initialCaseData!.caseId,
            nodeId: officer.Sop?.nextStage?.nodeId,
            status: officer.Sop?.nextStage?.data?.data?.config?.action,
            unitUser: officer.unit?.username
        };
        try {
            if (!(dispatchjson.caseId && dispatchjson.nodeId && dispatchjson.status && dispatchjson?.unitId)) {
                throw new Error("No data found in dispatch object");
            }
            const payload = await postDispatch(dispatchjson).unwrap();
            if (payload.msg?.toLocaleLowerCase() !== "success") {
                throw Error
            }
            addToast("success", `${caseStatus.find(items => officer.Sop?.nextStage?.data?.data?.config?.action === items.statusId)?.[language === "th" ? "th" : "en"] || ""} ${t("common.success")}`);
            dispatchUpdateLocate(dispatchjson)
            setCaseState(prev => prev ? { ...prev, status: dispatchjson.status } : prev);
            await triggerRefetchUnit();
            return true
            // eslint-disable-next-line @typescript-eslint/no-unused-vars
        } catch (error) {
            addToast("error", `${caseStatus.find(items => officer.Sop?.nextStage?.data?.data?.config?.action === items.statusId)?.[language === "th" ? "th" : "en"] || ""} ${t("status.failed")}`)
            setDisableButton(false);
            return false
        }

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [initialCaseData, postDispatch, triggerRefetchUnit]);

    // Runs the SOP dispatch stage for one officer. No toast and no refetch here:
    // a case can be handed to several officers in one go, and the caller decides
    // whether that means one message per officer or a single summary.
    const dispatchOfficer = useCallback(async (officer: Unit) => {
        const dispatchjson = {
            unitId: officer.unitId,
            caseId: initialCaseData!.caseId,
            nodeId: sopData?.data?.dispatchStage?.nodeId,
            status: sopData?.data?.dispatchStage?.data?.data?.config?.action,
            unitUser: officer.username
        };
        try {
            if (!(dispatchjson.caseId && dispatchjson.nodeId && dispatchjson.status && dispatchjson?.unitId)) {
                throw new Error("No data found in dispatch object");
            }
            await postDispatch(dispatchjson).unwrap();
            dispatchUpdateLocate(dispatchjson)
            setCaseState(prev => prev ? { ...prev, status: dispatchjson.status } : prev);
            return true
        } catch (error) {
            console.error('Dispatch failed:', error);
            return false
        }
    }, [initialCaseData, postDispatch, sopData?.data]);

    const handleDispatch = useCallback(async (officer: Unit) => {
        const isDispatched = await dispatchOfficer(officer);
        if (isDispatched) {
            addToast("success", t("case.display.toast.dispatch_success"));
            refetch()
        } else {
            addToast("error", t("case.display.toast.dispatch_fail"));
        }
        return isDispatched

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dispatchOfficer, refetch]);

    // Officers are dispatched one at a time so the backend applies the SOP stage
    // sequentially, but the case is refetched once at the end rather than per officer.
    const handleAssignOfficers = useCallback(async (selectedOfficers: Unit[]) => {
        if (selectedOfficers.length === 0) {
            setShowAssignModal(false);
            return;
        }

        const failedOfficerNames: string[] = [];
        for (const officer of selectedOfficers) {
            const isDispatched = await dispatchOfficer(officer);
            if (!isDispatched) {
                failedOfficerNames.push(officer.unitName);
            }
        }

        if (failedOfficerNames.length === 0) {
            addToast("success", t("case.display.toast.dispatch_success"));
        } else if (failedOfficerNames.length < selectedOfficers.length) {
            addToast("error", `${t("case.display.toast.dispatch_fail")}: ${failedOfficerNames.join(", ")}`);
        } else {
            addToast("error", t("case.display.toast.dispatch_fail"));
        }

        await refetch();
        setShowAssignModal(false);

    // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [dispatchOfficer, refetch]);

    // --- Assign / remove straight from the staff card on the map -------------
    //
    // The map only reports which marker was pressed; everything else - payload,
    // SOP stage, confirmation, toasts, refetch - stays here, and both mutations
    // are the ones the assign modal already uses, so the two paths cannot drift.

    // The SOP unit list is the single source of truth for "already assigned",
    // the same rule AssignOfficerModal applies to make already-assigned officers'
    // checkboxes unselectable (they stay listed for workload tracking). All three
    // reads below go through the one `assignedUnits` definition at the top of the
    // component, so a cancel reaches the map, the case panel and the chips at once.
    const assignedUnitIds = useMemo(
        () => new Set(assignedUnits.map((unit) => unit.unitId)),
        [assignedUnits]
    );

    // Each assigned unit's status ON THIS CASE - distinct from their global duty
    // status (StaffMarker.statusId), which is already shown elsewhere. An absent
    // key means "not assigned to this case", same as assignedUnitIds.has() would say.
    const assignedUnitStatusById = useMemo(
        () => new Map(assignedUnits.map((unit) => [unit.unitId, unit.statusId])),
        [assignedUnits]
    );

    const handleRequestAssignFromMap = useCallback((marker: StaffMarker) => {
        setMapStaffAction({
            action: "assign",
            unitId: marker.unitId,
            username: marker.username,
            unitName: marker.unitName
        });
    }, []);

    const handleRequestCaseDetails = useCallback(() => {
        setShowCaseDetailsModal(true);
    }, []);

    const handleRequestCancelFromMap = useCallback((marker: StaffMarker) => {
        setMapStaffAction({
            action: "cancel",
            unitId: marker.unitId,
            username: marker.username,
            unitName: marker.unitName
        });
    }, []);

    // No optimistic update: whether a unit ends up assigned is decided by the SOP
    // workflow on the backend, so the card waits for the refetched data instead
    // of flipping ahead of it and then contradicting itself.
    const handleConfirmMapStaffAction = useCallback(async () => {
        if (!mapStaffAction) {
            return;
        }
        const { action, unitId, username } = mapStaffAction;
        setSubmittingUnitId(unitId);
        try {
            if (action === "assign") {
                // handleDispatch reads only unitId / username off the Unit.
                await handleDispatch({ unitId, username } as Unit);
            } else {
                // Payload, refresh and toast all live in the handler, so this path
                // and the chip's Cancel button behave identically.
                await handleConfirmCancelUnit({ unitId, username });
            }
        } finally {
            setSubmittingUnitId(null);
        }
    }, [mapStaffAction, handleDispatch, handleConfirmCancelUnit]);

    // Drag-and-drop assignment: the dispatcher's drop IS the decision, so there is
    // no confirmation dialog. Unlike the dialog path this does not touch
    // `submittingUnitId` - several officers can be in flight at once, and the map
    // tracks each one's own pending state.
    const handleAssignNowFromMap = useCallback(
        (marker: StaffMarker) =>
            // handleDispatch reads only unitId / username off the Unit.
            handleDispatch({ unitId: marker.unitId, username: marker.username } as Unit),
        [handleDispatch]
    );

    // Batch-assign from the map's cluster (group) panel. Same per-officer
    // dispatch the table modal's handleAssignOfficers uses - one request per
    // selected member through the EXISTING single-assignment endpoint
    // (POST /dispatch/event), sent sequentially, with a single refetch at the
    // end. Documented intent: a dedicated batch endpoint is future work the
    // team has consciously deferred; the N-request cost is accepted.
    const handleBatchAssignFromMap = useCallback(
        async (markers: readonly StaffMarker[]) => {
            const failedNames: string[] = [];
            for (const marker of markers) {
                // dispatchOfficer reads only unitId / username off the Unit.
                const isDispatched = await dispatchOfficer(
                    { unitId: marker.unitId, username: marker.username } as Unit
                );
                if (!isDispatched) {
                    failedNames.push(marker.unitName);
                }
            }
            if (failedNames.length === 0) {
                addToast("success", t("case.display.toast.dispatch_success"));
            } else if (failedNames.length < markers.length) {
                addToast("error", `${t("case.display.toast.dispatch_fail")}: ${failedNames.join(", ")}`);
            } else {
                addToast("error", t("case.display.toast.dispatch_fail"));
            }
            await refetch();
        },
        [dispatchOfficer, refetch, addToast, t]
    );

    // Undo of a drag-and-drop assignment. No refetch of its own: the cancel
    // handler already refreshes from the server on every outcome, which is what
    // makes the staff panel drop its "assigned" state.
    const handleUndoAssignFromMap = useCallback(
        (marker: StaffMarker) =>
            handleConfirmCancelUnit({ unitId: marker.unitId, username: marker.username }),
        [handleConfirmCancelUnit]
    );

    // Turns on the map's staff layer. Same caseId the assign modal uses, since
    // both read /dispatch/{caseId}/units.
    const staffOverlay = useMemo(
        () => (initialCaseData?.caseId
            ? {
                caseId: initialCaseData.caseId,
                assignment: {
                    caseLabel: caseState?.workOrderNummber || initialCaseData.caseId,
                    assignedUnitIds,
                    assignedUnits,
                    assignedUnitStatusById,
                    // Same gate as the modal's `canDispatch`.
                    canAssign: sopData?.data?.dispatchStage?.data ? true : false,
                    canCancel: canCancelUnit,
                    submittingUnitId,
                    onRequestAssign: handleRequestAssignFromMap,
                    onRequestCancel: handleRequestCancelFromMap,
                    onAssignNow: handleAssignNowFromMap,
                    onBatchAssign: handleBatchAssignFromMap,
                    onUndoAssign: handleUndoAssignFromMap,
                    onRequestCaseDetails: handleRequestCaseDetails
                }
            }
            : undefined),
        [
            initialCaseData?.caseId,
            caseState?.workOrderNummber,
            assignedUnitIds,
            assignedUnits,
            assignedUnitStatusById,
            sopData?.data?.dispatchStage?.data,
            canCancelUnit,
            submittingUnitId,
            handleRequestAssignFromMap,
            handleRequestCancelFromMap,
            handleAssignNowFromMap,
            handleBatchAssignFromMap,
            handleUndoAssignFromMap,
            handleRequestCaseDetails
        ]
    );

    if (initialCaseData && isLoading) {
        return (
            <div className="relative flex-1 min-h-screen ">
                <div className="absolute inset-0 flex items-center justify-center dark:bg-gray-900 bg-opacity-70 dark:bg-opacity-70 z-50 rounded-2xl">
                    <div className="flex flex-col items-center">
                        <div className="animate-spin rounded-full h-10 w-10 border-t-2 border-b-2 border-blue-500 mb-4"></div>
                        <div className="text-lg text-gray-700 dark:text-gray-200 font-semibold">{t("common.loading")}</div>
                    </div>
                </div>
            </div>
        );
    }

    if ((sopData === undefined || isError)) {
        return (
            <div className="flex flex-col h-screen">
                {!disablePageMeta && <PageMeta title="Case Detail" description="Case Detail Page" />}
                <CaseHeader
                    disablePageMeta={disablePageMeta}
                    onBack={handleBack}
                    onOpenCustomerPanel={() => setIsCustomerPanelOpen(true)}
                />
                <div className="flex-1 overflow-hidden bg-white dark:bg-gray-800 md:flex rounded-2xl">
                    <div className="flex items-center justify-center h-full w-full">
                        <div className="text-center px-6 py-12">
                            <h3 className="text-xl font-semibold text-gray-900 dark:text-white mb-2">{t("common.error")}</h3>
                            {/* <p className="text-gray-600 dark:text-gray-400 mb-6 max-w-md mx-auto">
                                The case you're looking for doesn't exist or couldn't be loaded.
                            </p> */}
                            <RetryButton refetch={refetch} />
                        </div>
                    </div>
                </div>
            </div>
        );
    }
    return (
        <div className="flex flex-col h-screen">
            {!disablePageMeta && <PageMeta title="Case Detail" description="Case Detail Page" />}
            <CaseHeader
                disablePageMeta={disablePageMeta}
                onBack={handleBack}
                onOpenCustomerPanel={() => setIsCustomerPanelOpen(true)}
            />
            <div className="flex-1 overflow-hidden bg-white dark:bg-gray-800 md:flex rounded-2xl custom-scrollbar">
                <div className="flex flex-col md:flex-row h-full gap-1 w-full">
                    <div className="overflow-y-auto w-full md:w-2/3 lg:w-3/4 custom-scrollbar">
                        <div className="pr-0">
                            <div className="px-4 pt-6">
                                {(initialCaseData && sopData?.data) && (
                                    <CaseCard
                                        onAddSubCase={() => setShowCreateSupCase(true)}
                                        onAssignClick={() => setShowAssignModal(true)}
                                        onMessageHistoryClick={() => setShowMessageHistory(true)}
                                        onSendEmailClick={() => setShowSendEmail(true)}
                                        onEditClick={handleEditClick}
                                        caseData={sopData.data}
                                        editFormData={editFormData}
                                        setCaseData={setCaseState}
                                        highlightCommentId={highlightCommentId}
                                        slaControls={slaCaseControls}
                                    />
                                )}
                                <AttachedFiles
                                    files={caseState?.attachFile}
                                    canRemove={canDeleteAttachments}
                                    onRemove={handleRequestRemoveFile}
                                    type={"case"}
                                />
                                <AssignmentModeNotice
                                    choice={assignmentChoiceForCase}
                                    appliedBySystem={sopData?.data?.assignmentType === "auto"}
                                />
                                <AssignedOfficers
                                    SopUnit={unitWorkOrder}
                                    onSelectOfficer={handleSelectOfficer}
                                    onRemoveOfficer={handleRemoveOfficer}
                                    handleDispatch={handleUnitSopDispatch}
                                    unitStatus={caseStatus}
                                    handleCancel={handleCancelUnitClick}
                                    canCancel={canCancelUnit}
                                    caseStatus={caseState?.status || ""}
                                    schedule={{
                                        isSchedule: caseState?.requireSchedule || false
                                        , scheduleDate: caseState?.scheduleDate || ""
                                    }}
                                    canManageSla={slaCanManage}
                                    slaPendingKey={slaPendingKey}
                                    onSlaToggle={handleOfficerSlaToggle}
                                />
                                {showOfficersData && (
                                    <OfficerDataModal
                                        officer={showOfficersData}
                                        onOpenChange={() => setShowOFFicersData(null)}
                                        canManageSla={slaCanManage}
                                        slaPending={slaPendingKey === showOfficersData.unit.unitId}
                                        onSlaToggle={(next) => {
                                            void handleSlaToggle(
                                                { unitId: showOfficersData.unit.unitId },
                                                next,
                                                slaUnitTargetLabel(showOfficersData)
                                            );
                                        }}
                                    />
                                )}
                            </div>
                            <div className="px-4">
                                {editFormData && caseState ? (
                                    <div>
                                        <CaseFormFields
                                            caseState={caseState}
                                            onCaseChange={updateCaseState}
                                            isCreate={false}
                                            listCustomerData={listCustomerData}
                                        />
                                        <div className="flex justify-end items-center m-3">
                                            <Button onClick={handlePreviewShow} disabled={isSaving}>
                                                {t("case.display.save_change")}
                                            </Button>
                                        </div>
                                    </div>
                                ) : (
                                    <div>
                                        <FormFieldValueDisplay
                                            caseData={caseState}
                                            showMap
                                            staffOverlay={staffOverlay}
                                        />
                                        {!disableCloseCancelForm &&
                                            <div className=" col-span-2 bg-gray-50 dark:bg-gray-900 p-4 rounded-lg mb-3">
                                                <h3 className="text-blue-500 dark:text-blue-400">{t("case.display.result")}</h3>
                                                <div>
                                                    <div className="grid  grid-cols-[70%_30%] xl:grid-cols-[80%_20%] space-x-3">
                                                        <SearchableSelect
                                                            options={closeCaseOption.map(result => result[language == "th" ? "th" : "en"])}
                                                            value={caseState?.resultId || ""}
                                                            onChange={(e) => updateCaseState({ resultId: e })} placeholder={t("case.display.result_placeholder")}
                                                            className="  mb-2 items-center"
                                                        />
                                                        {permissions.hasPermission("case.attach_file") && <div>
                                                            <Button
                                                                size="sm"
                                                                variant="outline"
                                                                className="border-gray-300 dark:border-gray-600 text-gray-700 dark:text-gray-300 w-full"
                                                                onClick={handleButtonClick}
                                                            >
                                                                <Paperclip className="w-4 h-4 mr-2" />
                                                                {t("case.sop_card.attach_file")}
                                                            </Button>
                                                            <input
                                                                type="file"
                                                                accept="image/*"
                                                                ref={fileInputRef}
                                                                multiple
                                                                onChange={handleRusultFileChange}
                                                                style={{ display: "none" }}
                                                            />
                                                        </div>}
                                                    </div>
                                                    {isCloseStage && !selectedResId &&
                                                        <p className="mb-2 text-sm text-error-500 dark:text-error-400">
                                                            {t("case.display.close_case_result_hint")}
                                                        </p>
                                                    }

                                                    <div className="mb-3">
                                                        {/* <h3 className="text-gray-900 dark:text-gray-400 mx-3">Result Details</h3> */}
                                                        <TextAreaWithCounter
                                                            value={caseState?.resultDetail || ""}
                                                            maxLength={resultStringLimit}
                                                            // eslint-disable-next-line @typescript-eslint/no-explicit-any
                                                            onChange={(e: any) => updateCaseState({ resultDetail: e.target.value })}
                                                            placeholder={t("case.display.result_detail_placeholder")} className={`w-full h-20 p-2 appearance-none rounded bg-gray-200!  dark:bg-gray-800! ${COMMON_INPUT_CSS}`}
                                                        />
                                                    </div>
                                                    <AttachedFiles
                                                        files={caseState?.attachFile}
                                                        canRemove={canDeleteAttachments}
                                                        onRemove={handleRequestRemoveFile}
                                                        type={"close"}
                                                    />
                                                </div>
                                                {/* <DragDropFileUpload
                                                    files={caseState?.attachFile || []}
                                                    onFilesChange={handleFilesChange}
                                                    accept="image/*,.pdf,.doc,.docx,.txt"
                                                    maxSize={1}
                                                    className="mb-4"
                                                    type="close"
                                                    disableDelImageButton={true}
                                                    caseId={caseState?.workOrderNummber}
                                                /> */}
                                                <div className="flex justify-end items-end space-x-3">
                                                    {caseState?.status !== doneStatus && <div className="justify-end items-end flex">
                                                        <Button size="sm" onClick={() => setShowCancelCaseModal(true)} variant="outline">{t("case.display.cancel_case")}</Button>
                                                    </div>}
                                                    {permissions.hasPermission("case.close") &&
                                                        <div className="ml-2">
                                                            {/* Disabled until a result is chosen: the
                                                                server needs one, and a click that ends in
                                                                "missing data" looks like a broken button. */}
                                                            <Button size="sm" variant="primary" onClick={() => setShowCloseCaseModal(true)} disabled={!isCloseStage || disableButton || !selectedResId}>{t("case.display.close_case")}</Button>
                                                        </div>
                                                    }
                                                </div>
                                            </div>
                                        }
                                    </div>
                                )}
                            </div>
                        </div>
                    </div>
                    <div className={`
                        fixed top-0 right-0 h-full w-[90%] max-w-md z-40
                        transition-transform duration-300 ease-in-out
                        md:relative md:h-auto md:w-1/3 lg:w-1/4 md:translate-x-0 md:z-auto
                        md:border-l md:border-gray-200 md:dark:border-gray-800 px-1
                        ${isCustomerPanelOpen ? 'translate-x-0' : 'translate-x-full'}
                    `}>
                        <Panel
                            onClose={() => setIsCustomerPanelOpen(false)}
                            caseWorkOrderNumber={caseState?.workOrderNummber}
                            iotDevice={caseState?.iotDevice}
                            deviceMetaData={caseState?.deviceMetaData}
                            customerNumber={caseState?.customerData?.mobileNo}
                            customerId={caseState?.customerData?.id}
                            referCaseList={sopData?.data?.referCaseLists}
                            caseData={sopData?.data}
                            setCaseState={setCaseState}
                            refetchSop={refetch}
                        />



                    </div>
                </div>
            </div>
            {isCustomerPanelOpen && (
                <div
                    className="fixed inset-0 bg-black/60 z-30 md:hidden"
                    onClick={() => setIsCustomerPanelOpen(false)}
                />
            )}
            <PreviewDataBeforeSubmit
                caseData={{ ...caseState, updateBy: profile.username, lastUpdate: new Date().toISOString() } as CaseDetails}
                submitButton={handleSaveChanges}
                isOpen={showPreviewData}
                isCreate={false}
                onClose={() => setShowPreviewData(false)}
            />
            <CreateSubCaseModel
                caseData={initialCaseData}
                open={showCreateSupCase}
                onOpenChange={setShowCreateSupCase}
            />
            <AssignOfficerModal
                open={showAssignModal}
                onOpenChange={setShowAssignModal}
                caseId={initialCaseData?.caseId || ""}
                caseData={sopData?.data}
                onAssign={handleAssignOfficers}
                assignedOfficers={assignedOfficers}
                canDispatch={sopData?.data?.dispatchStage?.data ? true : false}
                sopUnitLists={sopData?.data?.unitLists || []}
                canManageSla={slaCanManage}
                onSlaChanged={async () => {
                    await refetch();
                    await triggerRefetchUnit();
                }}
            />
            <CaseMessageHistoryModal
                isOpen={showMessageHistory}
                onClose={() => setShowMessageHistory(false)}
                caseId={initialCaseData?.caseId || ""}
            />
            {/* The same shared drawer the case's Message History opens next to its tabs. Rendered as
                its own instance so opening or closing one never disturbs the other. */}
            <SendEmailDrawer
                isOpen={showSendEmail}
                onClose={() => setShowSendEmail(false)}
                caseId={initialCaseData?.caseId || ""}
            />
            <ConfirmationModal
                isOpen={showCancelUnitModal}
                onClose={() => setShowCancelUnitModal(false)}
                onConfirm={() => {
                    const unit = unitToCancel?.unit;
                    if (!unit) {
                        return;
                    }
                    // Cleared when the request settles, not before: the dialog's
                    // own text reads this value, and leaving it set afterwards
                    // means the last officer's name is still in state the next
                    // time the dialog is opened.
                    void handleConfirmCancelUnit(unit).finally(() => setUnitToCancel(null));
                }}
                title={t("case.display.cancel_case_assignment_title")}
                description={<>{t("case.display.cancel_case_assignment_detail")} <strong>{unitToCancel?.unit.username}</strong>?</>}
                confirmButtonText={t("common.confirm")}
                confirmButtonVariant="error"
                cancelButtonText={t("common.cancel")}
            />
            <CaseDetailsModal
                isOpen={showCaseDetailsModal}
                onClose={() => setShowCaseDetailsModal(false)}
                caseData={caseState}
            />
            {/* Assign / remove requested from the map. Rendered here, not inside
                the map: the map container is overflow-hidden and would clip a
                dialog, and the app already has a dialog stack to respect. */}
            <ConfirmationModal
                isOpen={mapStaffAction !== null}
                onClose={() => setMapStaffAction(null)}
                onConfirm={handleConfirmMapStaffAction}
                title={mapStaffAction?.action === "cancel"
                    ? t("case.display.map_staff_cancel_confirm_title")
                    : t("case.display.map_staff_assign_confirm_title")}
                description={t(
                    mapStaffAction?.action === "cancel"
                        ? "case.display.map_staff_cancel_confirm_message"
                        : "case.display.map_staff_assign_confirm_message",
                    {
                        name: mapStaffAction?.unitName ?? "",
                        caseId: caseState?.workOrderNummber ?? initialCaseData?.caseId ?? ""
                    }
                )}
                confirmButtonText={t("common.confirm")}
                confirmButtonVariant={mapStaffAction?.action === "cancel" ? "error" : "primary"}
                cancelButtonText={t("common.cancel")}
            />
            <ConfirmationModal
                isOpen={showCancelCaseModal}
                onClose={() => setShowCancelCaseModal(false)}
                onConfirm={handleConfirmCancelCase}
                title={t("case.display.cancel_case_title")}
                description={t("case.display.cancel_case_detail")}
                confirmButtonText={t("common.confirm")}
                confirmButtonVariant="error"
                cancelButtonText={t("common.cancel")}
            />
            <ConfirmationModal
                isOpen={showCloseCaseModal}
                onClose={() => setShowCloseCaseModal(false)}
                onConfirm={handleOnChickCloseButton}
                title={t("case.display.close_case_title")}
                description={t("case.display.close_case_detail")}
                confirmButtonText={t("common.confirm")}
                confirmButtonVariant="outline"
                cancelButtonText={t("common.cancel")}
            />

            {/* Attachment delete. The dialog owns the target: `onRemove` only opens it, so no
                request can be sent by a stray click on the card's remove button. */}
            <ConfirmationModal
                isOpen={filePendingDelete !== null}
                onClose={() => setFilePendingDelete(null)}
                onConfirm={() => { void handleConfirmRemoveFile(); }}
                title={t("case.display.delete_file")}
                description={
                    <>
                        {t("case.display.delete_file_confirm")}
                        <strong className="mt-2 block break-all">{pendingDeleteName}</strong>
                    </>
                }
                confirmButtonText={t("common.confirm")}
                confirmButtonVariant="error"
                cancelButtonText={t("common.cancel")}
            />

            <ToastContainer toasts={toasts} onRemove={removeToast} />
        </div>
    );
}