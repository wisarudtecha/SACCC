// src/cms/case-escalation/components/CaseEscalationManagement.tsx
/**
 * Case Escalation Management — the screen.
 *
 * Layout, mirroring the Email Template screen so System Configuration reads as one
 * area: a card with a description and an "Add" action, a scope row, then a TABLE of
 * configurations with its own pager. Creating and editing happen in a MODAL
 * (`CaseEscalationFormModal`), never inline, and every write is confirmed first.
 *
 * The screen owns:
 *   - the SCOPE selection (the pair every configuration belongs to);
 *   - the page slice of the list (the hook gives it every group);
 *   - the DIALOGS (form, save confirmation, delete confirmation, discard warning);
 *   - the FEEDBACK (toasts).
 * Everything about the draft itself lives in `useCaseEscalation`.
 *
 * WHY EVERY WRITE IS TWO-STEP. `SaveCaseEscalationRule` replaces the whole group: the
 * backend deletes every level the payload omits. A stray click on Save is therefore a
 * data change with no undo here, so the form's Save opens a confirmation that names the
 * scope, and only that confirmation calls the API. The same applies to Delete.
 *
 * ONE PLACEHOLDER READ and ONE TEMPLATE READ for the whole screen: both are passed to
 * every level, so ten levels cost one request each.
 *
 * UNSAVED-CHANGES COVERAGE, stated honestly: this screen guards every action that would
 * replace the draft (switch scope, open another configuration, close the editor,
 * discard) and registers a `beforeunload` warning for a full page unload. An in-app
 * ROUTE change cannot be intercepted here: this router is declarative (`<Routes>`), so
 * `useBlocker` is not available - only a data router provides it.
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
import {
  type CaseEscalationGroup,
  type CaseEscalationScope
} from "@/cms/case-escalation/types/caseEscalation.types";
import { useCaseEscalation } from "@/cms/case-escalation/hooks/useCaseEscalation";
import CaseEscalationList from "@/cms/case-escalation/components/CaseEscalationList";
import CaseEscalationFormModal from "@/cms/case-escalation/components/CaseEscalationFormModal";
import CaseEscalationConfirmDialog from "@/cms/case-escalation/components/CaseEscalationConfirmDialog";

/**
 * How many Email Templates the pickers ask for per page.
 *
 * `GetMessageTemplateLists` is paginated and has no "all" or "active only" contract, so
 * this is a page size, not a completeness claim: the screen offers "load more" while
 * the server reports more rows than were fetched. One request feeds EVERY level.
 */
const TEMPLATE_PAGE_SIZE = 50;

/** Rows of configurations per page. Mirrors the Email Template list's default. */
const DEFAULT_GROUP_PAGE_SIZE = 10;

/** Locale-correct label for a Case Type row. */
const readTypeLabel = (row: CaseTypeSubType, isThai: boolean): string => {
  const label = isThai ? row.th : row.en;
  return label || row.en || row.th || row.typeId;
};

/** Locale-correct label for a Case Sub-Type row. */
const readSubTypeLabel = (row: CaseTypeSubType, isThai: boolean): string => {
  const label = isThai ? row.subTypeTh : row.subTypeEn;
  return label || row.subTypeEn || row.subTypeTh || row.sTypeCode || row.sTypeId;
};

const CaseEscalationManagement: React.FC = () => {
  const { t, language } = useTranslation();
  const isThai = language === "th";
  const { toasts, addToast, removeToast } = useToast();

  // ---------------------------------------------------------------- scope state
  const [typeId, setTypeId] = useState("");
  const [subTypeId, setSubTypeId] = useState("");

  const scope: CaseEscalationScope | null =
    typeId && subTypeId ? { typeId, sTypeId: subTypeId } : null;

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

  const typeOptions = useMemo(() => {
    const seen = new Map<string, { value: string; label: string }>();
    for (const row of caseTypeRows) {
      if (!row?.typeId || seen.has(row.typeId)) {
        continue;
      }
      seen.set(row.typeId, { value: row.typeId, label: readTypeLabel(row, isThai) });
    }
    return [...seen.values()];
  }, [caseTypeRows, isThai]);

  const subTypeOptions = useMemo(() => {
    const seen = new Map<string, { value: string; label: string }>();
    for (const row of caseTypeRows) {
      if (!row?.sTypeId || row.typeId !== typeId || seen.has(row.sTypeId)) {
        continue;
      }
      seen.set(row.sTypeId, { value: row.sTypeId, label: readSubTypeLabel(row, isThai) });
    }
    return [...seen.values()];
  }, [caseTypeRows, isThai, typeId]);

  const typeLabel = typeOptions.find(option => option.value === typeId)?.label ?? typeId;
  const subTypeLabel =
    subTypeOptions.find(option => option.value === subTypeId)?.label ?? subTypeId;

  // --------------------------------------------------------------- the draft
  const {
    groups,
    groupTotal,
    isListLoading,
    isListError,
    isListPartial,
    refetchList,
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
  } = useCaseEscalation(scope);

  // ------------------------------------------------------------------- UI state
  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_GROUP_PAGE_SIZE);
  const [isFormOpen, setIsFormOpen] = useState(false);
  const [isSaveConfirmOpen, setIsSaveConfirmOpen] = useState(false);
  const [groupToDelete, setGroupToDelete] = useState<CaseEscalationGroup | null>(null);
  /** The action a dirty draft is blocking. `null` means no warning is open. */
  const [pendingAction, setPendingAction] = useState<(() => void) | null>(null);

  const totalConfigurations = groupTotal > 0 ? groupTotal : groups.length;
  const pageCount = Math.max(1, Math.ceil(groups.length / pageSize));
  // Clamp rather than trust: deleting the last row on a later page must not leave the
  // list pointing at a page that no longer exists.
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

  // A full page unload (reload, close, external link) cannot show a dialog, so it gets
  // the browser's own confirmation.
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

  // ---------------------------------------------------------------- scope actions
  const handleTypeChange = (nextTypeId: string) => {
    // Changing the Type invalidates the Sub-Type: the pair is the scope.
    runGuarded(() => {
      setTypeId(nextTypeId);
      setSubTypeId("");
      setPage(1);
    });
  };

  const handleSubTypeChange = (nextSubTypeId: string) => {
    runGuarded(() => {
      setSubTypeId(nextSubTypeId);
      setPage(1);
    });
  };

  // ------------------------------------------------------------------- form actions
  const handleCreate = () => {
    if (!scope) {
      return;
    }
    runGuarded(() => {
      startNewConfiguration();
      setIsFormOpen(true);
    });
  };

  const handleEdit = (groupId: string) => {
    runGuarded(() => {
      openGroup(groupId);
      setIsFormOpen(true);
    });
  };

  const handleRequestCloseForm = () => {
    // Closing with unsaved work asks first. Discarding re-reads the open group (or
    // resets a new draft), so the editor never reopens showing edits the admin
    // believed they had thrown away.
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
      // The Save button is disabled in this state; this branch exists so the guard
      // cannot be silent if that ever changes.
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

  const requestDelete = (group: CaseEscalationGroup) => {
    // One dialog at a time: the editor closes before the confirmation opens, so the
    // user never confirms against a dialog they cannot see.
    closeForm();
    setGroupToDelete(group);
  };

  const confirmDelete = async () => {
    if (!groupToDelete) {
      return;
    }
    const group = groupToDelete;
    setGroupToDelete(null);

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

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-white/3">
      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {/* No page title here: `PageBreadcrumb` above already renders the page's name. */}
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <p className="text-sm text-gray-500 dark:text-gray-400">
          {t("crud.case_escalation.subtitle")}
        </p>

        <Button
          onClick={handleCreate}
          variant="primary"
          className="h-11"
          disabled={!scope || isListLoading}
          startIcon={<PlusIcon className="h-4 w-4 fill-current" />}
          title={
            scope
              ? t("crud.case_escalation.action.create")
              : t("crud.case_escalation.scope.required")
          }
        >
          {t("crud.case_escalation.action.create")}
        </Button>
      </div>

      {/* ------------------------------------------------------------- scope */}
      <div className="mb-6 grid grid-cols-1 gap-4 sm:grid-cols-2">
        <div className="flex flex-col gap-1">
          <label
            htmlFor="case-escalation-type"
            className="text-sm font-medium text-gray-700 dark:text-gray-200"
          >
            {t("crud.case_escalation.scope.type")}
          </label>
          <CustomizableSelect
            id="case-escalation-type"
            multiple={false}
            options={typeOptions}
            value={typeId}
            disabled={isScopeLoading || isScopeError}
            onChange={next =>
              handleTypeChange(typeof next === "string" ? next : next[0] ?? "")
            }
            placeholder={t("crud.case_escalation.scope.type_placeholder")}
          />
        </div>

        <div className="flex flex-col gap-1">
          <label
            htmlFor="case-escalation-sub-type"
            className="text-sm font-medium text-gray-700 dark:text-gray-200"
          >
            {t("crud.case_escalation.scope.sub_type")}
          </label>
          <CustomizableSelect
            id="case-escalation-sub-type"
            multiple={false}
            options={subTypeOptions}
            value={subTypeId}
            disabled={!typeId || isScopeLoading || isScopeError}
            onChange={next =>
              handleSubTypeChange(typeof next === "string" ? next : next[0] ?? "")
            }
            placeholder={
              typeId
                ? t("crud.case_escalation.scope.sub_type_placeholder")
                : t("crud.case_escalation.scope.sub_type_first")
            }
          />
        </div>
      </div>

      {isScopeError && (
        <p role="alert" className="mb-4 text-sm text-error-600 dark:text-error-400">
          {t("crud.case_escalation.scope.error")}
        </p>
      )}

      {/* -------------------------------------------------------------- list */}
      {!scope ? (
        <p className="rounded-lg border border-dashed border-gray-300 py-12 text-center text-sm text-gray-500 dark:border-gray-700 dark:text-gray-400">
          {t("crud.case_escalation.scope.required")}
        </p>
      ) : (
        <>
          <CaseEscalationList
            groups={visibleGroups}
            isLoading={isListLoading}
            isError={isListError}
            isPartial={isListPartial}
            isPastTheEnd={isPastTheEnd}
            isDeleting={isDeleting}
            onRefresh={() => void refetchList()}
            onEdit={handleEdit}
            onDelete={group => requestDelete(group)}
          />

          {!isListLoading && !isListError && totalConfigurations > 0 && (
            <div className="mt-4">
              <Pagination
                endEntry={Math.min(pageStart + visibleGroups.length, groups.length)}
                pagination={{ page: currentPage, pageSize, total: totalConfigurations }}
                startEntry={visibleGroups.length > 0 ? pageStart + 1 : 0}
                totalPages={pageCount}
                onPageChange={nextPage =>
                  setPage(Math.min(Math.max(1, nextPage), pageCount))
                }
                onPageSizeChange={nextSize => {
                  setPageSize(nextSize);
                  setPage(1);
                }}
              />
            </div>
          )}
        </>
      )}

      {/* --------------------------------------------------------- editor modal */}
      {scope && (
        <CaseEscalationFormModal
          isOpen={isFormOpen}
          scope={scope}
          typeLabel={typeLabel}
          subTypeLabel={subTypeLabel}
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
                typeId: scope.typeId,
                sTypeId: scope.sTypeId,
                levels: []
              }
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
      )}

      {/* --------------------------------------------------- save confirmation */}
      <CaseEscalationConfirmDialog
        isOpen={isSaveConfirmOpen}
        title={t("crud.case_escalation.dialog.save.title")}
        body={t("crud.case_escalation.dialog.save.body", {
          type: typeLabel,
          subType: subTypeLabel,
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
        // Naming the scope is the point: the admin must see WHICH configuration they
        // are about to remove, and that every rule in it goes with it.
        body={t("crud.case_escalation.dialog.delete.body", {
          type: typeLabel,
          subType: subTypeLabel
        })}
        note={t("crud.case_escalation.dialog.delete.irreversible")}
        confirmLabel={t("crud.case_escalation.dialog.delete.confirm")}
        confirmVariant="error"
        isBusy={isDeleting}
        onConfirm={() => void confirmDelete()}
        onCancel={() => setGroupToDelete(null)}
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
