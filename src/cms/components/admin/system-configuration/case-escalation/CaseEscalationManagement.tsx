// src/cms/case-escalation/components/CaseEscalationManagement.tsx
/**
 * Case Escalation Management — the screen.
 *
 * Layout, mirroring the Email Template screen so System Configuration reads as one area:
 * a card with a description and an "Add" action, optional FILTERS, then a TABLE of every
 * configuration with its own pager. Create, Edit and View are modals, and every write is
 * confirmed first.
 *
 * THE LIST IS NOT SCOPED TO ONE PAIR. `GetListCaseEscalationRule` does not require
 * `typeId`/`sTypeId`, so the screen reads the organisation's whole list and the two
 * filters narrow it afterwards - client-side, over the groups already fetched, so changing
 * a filter never re-runs the sweep. The pair is chosen where it is actually needed: in the
 * Create dialog (and locked in Edit, because Save identifies the group by it).
 *
 * FILTER RULES, shared with the Create dialog (`applyCaseEscalationScopeChange`): either
 * half may be picked first; picking a Sub-Type fills in its Type; a Sub-Type that does not
 * belong to the chosen Type is cleared; clearing the Type clears the Sub-Type.
 *
 * The screen owns the filters, the page slice, the DIALOGS (editor, viewer, save
 * confirmation, delete confirmation, discard warning) and the FEEDBACK. Everything about
 * the draft itself lives in `useCaseEscalation`.
 *
 * UNSAVED-CHANGES COVERAGE, stated honestly: this screen guards every action that would
 * replace the draft (change a filter, open another configuration, close the editor,
 * discard) and registers a `beforeunload` warning for a full page unload. An in-app ROUTE
 * change cannot be intercepted here: this router is declarative (`<Routes>`), so
 * `useBlocker` is not available.
 */
import React, { useCallback, useEffect, useMemo, useState } from "react";
import { PlusIcon } from "@/core/icons";
import { useTranslation } from "@/core/hooks/useTranslation";
import Button from "@/core/components/ui/button/Button";
import CustomizableSelect from "@/core/components/form/CustomizableSelect";
import { Pagination } from "@/core/components/crud/Pagination";
import { ToastContainer } from "@/core/components/crud/ToastContainer";
import { useToast } from "@/core/hooks/useToast";
import { toMessageTemplateList } from "@/core/utils/messageTemplate";
import { useEmailPlaceholders } from "@/core/components/email-placeholder/useEmailPlaceholders";
import { useGetMessageTemplatesQuery } from "@/core/store/api/messageTemplateApi";
import { useGetCaseTypesSubTypesQuery } from "@/cms/store/api/serviceApi";
import type { CaseTypeSubType } from "@/cms/types/case";
import type { CaseEscalationGroup } from "@/cms/types/caseEscalation";
import { useCaseEscalation } from "@/cms/hooks/useCaseEscalation";
import {
  applyCaseEscalationScopeChange,
  buildCaseEscalationScopeIndex,
  readCaseEscalationSubTypeOptions,
  readCaseEscalationTypeOptions,
  type CaseEscalationScopeSelection
} from "@/cms/utils/caseEscalationScope";
import CaseEscalationList from "./CaseEscalationList";
import CaseEscalationFormModal from "./CaseEscalationFormModal";
import CaseEscalationViewModal from "./CaseEscalationViewModal";
import CaseEscalationConfirmDialog from "./CaseEscalationConfirmDialog";

/**
 * How many Email Templates the pickers ask for per page.
 *
 * `GetMessageTemplateLists` is paginated and has no "all" or "active only" contract, so
 * this is a page size, not a completeness claim: the screen offers "load more" while the
 * server reports more rows than were fetched. One request feeds EVERY level.
 */
const TEMPLATE_PAGE_SIZE = 50;

/** Rows of configurations per page. Mirrors the Email Template list's default. */
const DEFAULT_GROUP_PAGE_SIZE = 10;

/** Select option value for "no filter". */
const ANY = "";

/** The label of one option, or the raw value when the list does not carry it. */
const readOptionLabel = (
  options: { value: string; label: string }[],
  value: string
): string => options.find(option => option.value === value)?.label ?? value;

const CaseEscalationManagement: React.FC = () => {
  const { t, language } = useTranslation();
  const isThai = language === "th";
  const { toasts, addToast, removeToast } = useToast();

  // -------------------------------------------------------------------- filters
  const [filters, setFilters] = useState<CaseEscalationScopeSelection>({
    typeId: ANY,
    sTypeId: ANY
  });
  const [showFilters, setShowFilters] = useState(false);

  // -------------------------------------------------------------- shared sources
  const placeholderSource = useEmailPlaceholders();

  /** The template page size, not a row count: "load more" grows it for every level. */
  const [templateLength, setTemplateLength] = useState(TEMPLATE_PAGE_SIZE);

  const { data: templatesData, isLoading: isTemplatesLoading, isError: isTemplatesError } =
    useGetMessageTemplatesQuery({ type: "email", start: 0, length: templateLength });

  const templates = useMemo(
    () => toMessageTemplateList(templatesData?.data),
    [templatesData]
  );

  const templateNamesById = useMemo(
    () => new Map(templates.map(template => [template.id, template.name])),
    [templates]
  );

  const templateTotalRecords = useMemo(() => {
    const reported = Number(templatesData?.totalRecords ?? 0);
    return Number.isFinite(reported) && reported >= 0 ? reported : templates.length;
  }, [templatesData, templates.length]);

  const templateHasMore = templates.length < templateTotalRecords;

  // ------------------------------------------------------- case type / sub-type
  const { data: caseTypesData, isLoading: isScopeLoading, isError: isScopeError } =
    useGetCaseTypesSubTypesQuery(null);

  const caseTypeRows = useMemo(
    () => (caseTypesData?.data as CaseTypeSubType[] | undefined) ?? [],
    [caseTypesData]
  );

  /** `typeId`/`sTypeId` -> names, from the ONE type-list read. */
  const scopeIndex = useMemo(
    () => buildCaseEscalationScopeIndex(caseTypeRows),
    [caseTypeRows]
  );

  const typeOptions = useMemo(
    () => [
      { value: ANY, label: t("crud.case_escalation.scope.any_type") },
      ...readCaseEscalationTypeOptions(scopeIndex, isThai)
    ],
    [scopeIndex, isThai, t]
  );

  const subTypeOptions = useMemo(
    () => [
      { value: ANY, label: t("crud.case_escalation.scope.any_sub_type") },
      // Narrowed to the chosen Type: the pair rules make a mismatched child impossible.
      ...readCaseEscalationSubTypeOptions(scopeIndex, isThai, filters.typeId)
    ],
    [scopeIndex, isThai, filters.typeId, t]
  );

  // --------------------------------------------------------------- the draft
  const {
    groups,
    isListLoading,
    isListError,
    isListPartial,
    refetchList,
    draftScope,
    setDraftScope,
    selectedGroupId,
    isDetailLoading,
    isDetailError,
    refetchDetail,
    levels,
    isDirty,
    canAddLevel,
    validation,
    openGroup,
    startNewConfiguration,
    discardDraft,
    updateLevel,
    addLevel,
    removeLevel,
    saveConfiguration,
    deleteConfiguration,
    isSaving,
    isDeleting
  } = useCaseEscalation({ filters });

  // ------------------------------------------------------------------- UI state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_GROUP_PAGE_SIZE);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState(false);
  const [viewingGroup, setViewingGroup] = useState<CaseEscalationGroup | null>(null);
  const [groupToDelete, setGroupToDelete] = useState<CaseEscalationGroup | null>(null);
  /** The modal a cancelled delete confirmation should return to. */
  const [deleteReturnTarget, setDeleteReturnTarget] = useState<
    { kind: "view"; group: CaseEscalationGroup } | { kind: "form" } | null
  >(null);
  /** The action a dirty draft is blocking. `null` means no warning is open. */
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  // Paging is over the FILTERED groups, which is what the admin is looking at; the count
  // shown is that same number, not the server's organisation-wide total.
  const filteredTotal = groups.length;
  const pageCount = Math.max(1, Math.ceil(filteredTotal / pageSize));
  const currentPage = Math.min(page, pageCount);
  const pageStart = (currentPage - 1) * pageSize;
  const visibleGroups = groups.slice(pageStart, pageStart + pageSize);

  const closeForm = useCallback(() => {
    setIsFormOpen(false);
    setIsSaveConfirmOpen(false);
  }, []);

  /** Run `action` now, or ask first when the draft holds unsaved work. */
  const runGuarded = useCallback(
    (action: () => void) => {
      if (isDirty) {
        setPendingAction(() => action);
        return;
      }
      action();
    },
    [isDirty]
  );

  // A full page unload (reload, close, external link) cannot show a dialog, so it gets the
  // browser's own confirmation.
  useEffect(() => {
    if (!isDirty) {
      return;
    }
    const handleBeforeUnload = (event: BeforeUnloadEvent) => {
      event.preventDefault();
      // Chrome requires a returnValue for the prompt to appear.
      event.returnValue = "";
    };
    window.addEventListener("beforeunload", handleBeforeUnload);
    return () => window.removeEventListener("beforeunload", handleBeforeUnload);
  }, [isDirty]);

  // ---------------------------------------------------------------- filter actions
  const handleFilterChange = (change: { typeId?: string; sTypeId?: string }) => {
    runGuarded(() => {
      setFilters(current => applyCaseEscalationScopeChange(current, change, scopeIndex));
      setPage(1);
    });
  };

  // ------------------------------------------------------------------- form actions
  const handleCreate = () => {
    runGuarded(() => {
      // Prefill from the filters when they already name a pair: the admin filtered down to
      // a configuration, so that is almost certainly the one they mean to add to.
      const seed =
        filters.typeId && filters.sTypeId
          ? { typeId: filters.typeId, sTypeId: filters.sTypeId }
          : null;
      startNewConfiguration(seed);
      setIsFormOpen(true);
    });
  };

  const handleEdit = (group: CaseEscalationGroup) => {
    runGuarded(() => {
      setViewingGroup(null);
      openGroup(group);
      setIsFormOpen(true);
    });
  };

  const handleRequestCloseForm = () => {
    // Closing with unsaved work asks first. Discarding re-reads the open group (or resets a
    // new draft), so the editor never reopens showing edits the admin threw away.
    runGuarded(() => {
      void discardDraft();
      closeForm();
    });
  };

  /** The confirmation dialog is the ONLY path to a save. */
  const confirmSave = async () => {
    const result = await saveConfiguration();
    setIsSaveConfirmOpen(false);

    if (result.ok) {
      addToast("success", t("crud.case_escalation.toast.save_success"));
      closeForm();
      return;
    }
    if (result.reason === "invalid") {
      // The Save button is disabled in this state; this branch exists so the guard cannot
      // be silent if that ever changes.
      addToast("error", t("crud.case_escalation.toast.save_invalid"));
      return;
    }
    // The draft stays open and untouched, so the work is not lost.
    addToast(
      "error",
      t("crud.case_escalation.toast.save_error", {
        message: result.message || t("crud.case_escalation.toast.unknown_error")
      })
    );
  };

  const requestDelete = (
    group: CaseEscalationGroup,
    origin: "list" | "view" | "form" = "list"
  ) => {
    // One dialog at a time: the editor and the viewer close before the confirmation opens,
    // so the user never confirms against a dialog they cannot see. Keep enough state to
    // return to the modal the delete came from when the confirmation is cancelled; a
    // delete started directly from the list has no previous modal.
    if (origin === "view") {
      setViewingGroup(null);
      setDeleteReturnTarget({ kind: "view", group });
    } else if (origin === "form") {
      closeForm();
      setDeleteReturnTarget({ kind: "form" });
    } else {
      closeForm();
      setViewingGroup(null);
      setDeleteReturnTarget(null);
    }
    setGroupToDelete(group);
  };

  const cancelDelete = () => {
    const target = deleteReturnTarget;
    setGroupToDelete(null);
    setDeleteReturnTarget(null);
    if (!target) {
      return;
    }
    if (target.kind === "view") {
      setViewingGroup(target.group);
    } else {
      setIsFormOpen(true);
    }
  };

  const confirmDelete = async () => {
    if (!groupToDelete) {
      return;
    }
    const group = groupToDelete;
    setGroupToDelete(null);
    setDeleteReturnTarget(null);

    const result = await deleteConfiguration(group.groupId);
    if (result.ok) {
      addToast("success", t("crud.case_escalation.toast.delete_success"));
      return;
    }
    addToast(
      "error",
      t("crud.case_escalation.toast.delete_error", {
        message:
          (result.reason === "request" ? result.message : "") ||
          t("crud.case_escalation.toast.unknown_error")
      })
    );
  };

  const confirmPendingAction = () => {
    const action = pendingAction;
    setPendingAction(null);
    action?.();
  };

  const isPastTheEnd = visibleGroups.length === 0 && groups.length > 0;
  const draftTypeName = draftScope
    ? readOptionLabel(typeOptions, draftScope.typeId)
    : "";
  const draftSubTypeName = draftScope
    ? readOptionLabel(subTypeOptions, draftScope.sTypeId)
    : "";

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-white/3">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* No page title here: `PageBreadcrumb` above already renders the page's name. */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.subtitle")}
        </p>

        <div className="flex flex-wrap items-center gap-2">
          <button
            type="button"
            id="case-escalation-filter-toggle"
            aria-expanded={showFilters}
            aria-controls="case-escalation-filters"
            onClick={() => setShowFilters(previous => !previous)}
            className="inline-flex h-11 items-center justify-center gap-2 rounded-lg bg-white px-4 text-sm font-medium text-gray-700 ring-1 ring-inset ring-gray-300 transition hover:bg-gray-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700 dark:hover:bg-white/[0.03] dark:hover:text-gray-300"
          >
            {t(
              showFilters
                ? "crud.case_escalation.filter.hide"
                : "crud.case_escalation.filter.toggle"
            )}
          </button>

          <Button
            onClick={handleCreate}
            variant="primary"
            className="h-11"
            disabled={isListLoading}
            startIcon={<PlusIcon className="h-4 w-4 fill-current" />}
          >
            {t("crud.case_escalation.action.create")}
          </Button>
        </div>
      </div>

      {/* ------------------------------------------------------------ filters */}
      {showFilters && (
        <div
          id="case-escalation-filters"
          className="mb-6 flex flex-col gap-4 sm:flex-row sm:flex-wrap sm:items-end"
        >
          <div className="flex w-56 max-w-full flex-col gap-1">
            <label
              htmlFor="case-escalation-filter-type"
              className="text-sm font-medium text-gray-700 dark:text-gray-200"
            >
              {t("crud.case_escalation.scope.type")}
            </label>
            <CustomizableSelect
              id="case-escalation-filter-type"
              multiple={false}
              options={typeOptions}
              value={filters.typeId}
              disabled={isScopeLoading || isScopeError}
              onChange={next => {
                const chosen = typeof next === "string" ? next : next[0] ?? "";
                handleFilterChange({ typeId: chosen });
              }}
              placeholder={t("crud.case_escalation.scope.any_type")}
            />
          </div>

          <div className="flex w-56 max-w-full flex-col gap-1">
            <label
              htmlFor="case-escalation-filter-sub-type"
              className="text-sm font-medium text-gray-700 dark:text-gray-200"
            >
              {t("crud.case_escalation.scope.sub_type")}
            </label>
            <CustomizableSelect
              id="case-escalation-filter-sub-type"
              multiple={false}
              options={subTypeOptions}
              value={filters.sTypeId}
              disabled={isScopeLoading || isScopeError}
              onChange={next => {
                const chosen = typeof next === "string" ? next : next[0] ?? "";
                handleFilterChange({ sTypeId: chosen });
              }}
              placeholder={t("crud.case_escalation.scope.any_sub_type")}
            />
          </div>
        </div>
      )}

      {isScopeError && (
        <p role="alert" className="mb-4 text-sm text-error-600 dark:text-error-400">
          {t("crud.case_escalation.scope.error")}
        </p>
      )}

      {/* --------------------------------------------------------------- list */}
      <CaseEscalationList
        groups={visibleGroups}
        scopeIndex={scopeIndex}
        isThai={isThai}
        templateNamesById={templateNamesById}
        isLoading={isListLoading}
        isError={isListError}
        isPartial={isListPartial}
        isPastTheEnd={isPastTheEnd}
        isDeleting={isDeleting}
        onRefresh={() => void refetchList()}
        onView={group => setViewingGroup(group)}
        onEdit={handleEdit}
        onDelete={group => requestDelete(group, "list")}
      />

      {!isListLoading && !isListError && filteredTotal > 0 && (
        <div className="mt-4">
          <Pagination
            endEntry={Math.min(pageStart + visibleGroups.length, filteredTotal)}
            pagination={{ page: currentPage, pageSize, total: filteredTotal }}
            startEntry={visibleGroups.length > 0 ? pageStart + 1 : 0}
            totalPages={pageCount}
            onPageChange={nextPage => setPage(Math.min(Math.max(1, nextPage), pageCount))}
            onPageSizeChange={nextSize => {
              setPageSize(nextSize);
              setPage(1);
            }}
          />
        </div>
      )}

      {/* --------------------------------------------------------- editor modal */}
      <CaseEscalationFormModal
        isOpen={isFormOpen}
        draftScope={draftScope}
        onScopeChange={setDraftScope}
        scopeIndex={scopeIndex}
        isThai={isThai}
        selectedGroupId={selectedGroupId}
        levels={levels}
        validation={validation}
        isDirty={isDirty}
        canAddLevel={canAddLevel}
        isSaving={isSaving}
        isDeleting={isDeleting}
        isDetailLoading={isDetailLoading}
        isDetailError={isDetailError}
        onRefreshDetail={() => void refetchDetail()}
        onAddLevel={addLevel}
        onRemoveLevel={removeLevel}
        onChangeLevel={updateLevel}
        onRequestSave={() => setIsSaveConfirmOpen(true)}
        onRequestDelete={groupId =>
          requestDelete(
            groups.find(group => group.groupId === groupId) ?? {
              groupId,
              typeId: draftScope?.typeId ?? "",
              sTypeId: draftScope?.sTypeId ?? "",
              levels: []
            },
            "form"
          )
        }
        onRequestClose={handleRequestCloseForm}
        placeholderSource={placeholderSource}
        templates={templates}
        isTemplatesLoading={isTemplatesLoading}
        isTemplatesError={isTemplatesError}
        templateTotalRecords={templateTotalRecords}
        templateNamesById={templateNamesById}
        templateHasMore={templateHasMore}
        onShowMoreTemplates={() =>
          setTemplateLength(previous => previous + TEMPLATE_PAGE_SIZE)
        }
      />

      {/* ----------------------------------------------------------- view modal */}
      <CaseEscalationViewModal
        group={viewingGroup}
        onClose={() => setViewingGroup(null)}
        onEdit={handleEdit}
        onDelete={group => requestDelete(group, "view")}
        scopeIndex={scopeIndex}
        isThai={isThai}
        templates={templates}
        templateNamesById={templateNamesById}
        placeholderSource={placeholderSource}
      />

      {/* --------------------------------------------------- save confirmation */}
      <CaseEscalationConfirmDialog
        isOpen={isSaveConfirmOpen}
        title={t("crud.case_escalation.dialog.save.title")}
        body={t("crud.case_escalation.dialog.save.body", {
          type: draftTypeName || "-",
          subType: draftSubTypeName || "-",
          count: String(levels.length)
        })}
        note={t("crud.case_escalation.dialog.save.note")}
        confirmLabel={t("crud.case_escalation.dialog.save.confirm")}
        isBusy={isSaving}
        onConfirm={() => void confirmSave()}
        onCancel={() => setIsSaveConfirmOpen(false)}
      />

      {/* ------------------------------------------------- delete confirmation */}
      <CaseEscalationConfirmDialog
        isOpen={groupToDelete !== null}
        title={t("crud.case_escalation.dialog.delete.title")}
        // Naming the pair is the point: the admin must see WHICH configuration they are
        // about to remove, and that every rule in it goes with it.
        body={t("crud.case_escalation.dialog.delete.body", {
          type: groupToDelete
            ? readOptionLabel(typeOptions, groupToDelete.typeId)
            : "-",
          subType: groupToDelete
            ? readOptionLabel(subTypeOptions, groupToDelete.sTypeId)
            : "-"
        })}
        note={t("crud.case_escalation.dialog.delete.irreversible")}
        confirmLabel={t("crud.case_escalation.dialog.delete.confirm")}
        confirmVariant="error"
        isBusy={isDeleting}
        onConfirm={() => void confirmDelete()}
        onCancel={cancelDelete}
      />

      {/* ------------------------------------------------------ discard warning */}
      <CaseEscalationConfirmDialog
        isOpen={pendingAction !== null}
        title={t("crud.case_escalation.dialog.discard.title")}
        body={t("crud.case_escalation.dialog.discard.body")}
        confirmLabel={t("crud.case_escalation.dialog.discard.confirm")}
        confirmVariant="error"
        cancelLabel={t("crud.case_escalation.dialog.keep_editing")}
        onConfirm={confirmPendingAction}
        onCancel={() => setPendingAction(null)}
      />
    </div>
  );
};

export default CaseEscalationManagement;
