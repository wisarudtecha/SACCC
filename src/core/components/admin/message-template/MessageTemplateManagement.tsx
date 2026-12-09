// src/core/components/admin/message-template/MessageTemplateManagement.tsx
//
// Email Templates list (System Configuration). Phase 0: basic CRUD only.
//
// Pagination is SERVER-SIDE by design: the query sends (type, start, length) and
// the screen pages/renders one page of rows, using the backend's own
// totalFiltered/totalPage. There is no client-side slicing of a full dataset and
// no search/sorting UI, because GetMessageTemplateLists has neither
// (MessageTemplateListInput is { type, start, length } only).
//
// The list query lives here so `refetch` can drive the retry button. Create,
// update and delete each live in a small dialog that owns its own mutation; they
// report back through onSaved/onDeleted/onError so this screen owns the toasts
// and the one shared toast container.
import React, { useState } from "react";
import {
  CheckLineIcon,
  EyeIcon,
  PencilIcon,
  PlusIcon,
  TimeIcon,
  TrashBinIcon
} from "@/core/icons";
import { PermissionGate } from "@/core/components/auth/PermissionGate";
import { Pagination } from "@/core/components/crud/Pagination";
import { ToastContainer } from "@/core/components/crud/ToastContainer";
import { Table, TableBody, TableCell, TableHeader, TableRow } from "@/core/components/ui/table";
import Button from "@/core/components/ui/button/Button";
import { useToast } from "@/core/hooks/useToast";
import { useTranslation } from "@/core/hooks/useTranslation";
import { capitalizeWords } from "@/core/utils/stringFormatters";
import { useGetMessageTemplatesQuery } from "@/core/store/api/messageTemplateApi";
import type { MessageTemplate } from "@/core/types/messageTemplate";
import {
  readMessageTemplateListTotals,
  toMessageTemplateList
} from "@/core/utils/messageTemplate";
import MessageTemplateDeleteDialog from "./MessageTemplateDeleteDialog";
import MessageTemplateFormModal from "./MessageTemplateFormModal";
import MessageTemplateViewModal from "./MessageTemplateViewModal";
import {
  MESSAGE_TEMPLATE_DELETE_PERMISSION,
  MESSAGE_TEMPLATE_MANAGE_PERMISSION
} from "./permissions";

/** Field list this page reads; the kind is chosen per template in the form. */
const DEFAULT_PAGE_SIZE = 10;

// The whole route is gated by `settings.view`; write actions use the shared
// constants so the list, View -> Edit and Edit -> Delete stay in step.
const MANAGE_PERMISSION = MESSAGE_TEMPLATE_MANAGE_PERMISSION;
const DELETE_PERMISSION = MESSAGE_TEMPLATE_DELETE_PERMISSION;

const StatusBadge: React.FC<{ active: boolean }> = ({ active }) => {
  const { t } = useTranslation();
  const Icon = active ? CheckLineIcon : TimeIcon;

  return (
    <span
      className={`inline-flex items-center gap-1 rounded-full px-2 py-1 text-xs font-medium ${
        active
          ? "bg-green-100 text-green-800 dark:bg-green-800 dark:text-green-100"
          : "bg-red-100 text-red-800 dark:bg-red-800 dark:text-red-100"
      }`}
    >
      <Icon className="h-4 w-4" />
      {active ? t("common.active") : t("common.inactive")}
    </span>
  );
};

const MessageTemplateManagement: React.FC = () => {
  const { t } = useTranslation();
  const { toasts, addToast, removeToast } = useToast();

  const [page, setPage] = useState(1);
  const [pageSize, setPageSize] = useState(DEFAULT_PAGE_SIZE);

  const [formMode, setFormMode] = useState<"create" | "edit" | null>(null);
  const [formTemplateId, setFormTemplateId] = useState<string | undefined>(undefined);
  const [viewTemplateId, setViewTemplateId] = useState<string | null>(null);
  const [deleteTarget, setDeleteTarget] = useState<Pick<MessageTemplate, "id" | "name"> | null>(null);

  const pageStart = (page - 1) * pageSize;
  // No `type` filter: this screen is now the home of every message template, so a
  // record another feature creates (once the backend accepts another kind) must not
  // be invisible here.
  const { data: response, isLoading, isError, refetch } = useGetMessageTemplatesQuery({
    start: pageStart,
    length: pageSize
  });

  const templates = toMessageTemplateList(response?.data);
  const totals = readMessageTemplateListTotals(response, pageSize);
  // A backend that omits the counts (normalizeToApiResponse then reports 0) must
  // not make a populated page look empty in the footer.
  const totalRecords = Math.max(totals.totalFiltered, pageStart + templates.length);

  const openCreate = () => {
    setFormTemplateId(undefined);
    setFormMode("create");
  };

  const openEdit = (template: MessageTemplate) => {
    setFormTemplateId(template.id);
    setFormMode("edit");
  };

  // View -> Edit: close the read-only panel first so only one dialog is mounted.
  const openEditFromView = (id: string) => {
    setViewTemplateId(null);
    setFormTemplateId(id);
    setFormMode("edit");
  };

  // Edit -> Delete: hand the record to the confirmation dialog; the form never
  // saves on the way out.
  const openDeleteFromForm = (template: Pick<MessageTemplate, "id" | "name">) => {
    setFormMode(null);
    setFormTemplateId(undefined);
    setDeleteTarget(template);
  };

  const closeForm = () => {
    setFormMode(null);
    setFormTemplateId(undefined);
  };

  const handleSaved = (message: string) => {
    addToast("success", message);
    closeForm();
  };

  const handleDeleted = (message: string) => {
    addToast("success", message);
    setDeleteTarget(null);

    // The tag invalidation already re-runs this page. Deleting the only row on a
    // later page would leave it empty, so step back once instead of showing a
    // blank page as if the list were empty.
    if (templates.length === 1 && page > 1) {
      setPage(page - 1);
    }
  };

  const handlePageChange = (nextPage: number) => {
    setPage(Math.min(Math.max(1, nextPage), totals.totalPage));
  };

  const handlePageSizeChange = (nextSize: number) => {
    setPageSize(nextSize);
    setPage(1);
  };

  const handleError = (message: string) => {
    addToast("error", message);
  };

  return (
    <div className="rounded-2xl border border-gray-200 bg-white p-6 dark:border-gray-700 dark:bg-white/3">
      <div className="mb-4 flex flex-col gap-3 sm:flex-row sm:items-center sm:justify-between">
        <div>
          <h3 className="text-lg font-semibold text-gray-900 dark:text-white">
            {t("crud.message_template.list.title")}
          </h3>
          <p className="text-sm text-gray-500 dark:text-gray-400">
            {t("crud.message_template.list.subtitle")}
          </p>
        </div>

        <PermissionGate permission={MANAGE_PERMISSION}>
          <Button
            onClick={openCreate}
            variant="primary"
            className="h-11"
            startIcon={<PlusIcon className="h-4 w-4 fill-current" />}
          >
            {t("crud.message_template.action.add")}
          </Button>
        </PermissionGate>
      </div>

      {isLoading ? (
        <p className="py-12 text-center text-gray-500 dark:text-gray-400">
          {t("crud.common.loading_records")}
        </p>
      ) : isError ? (
        <div className="py-12 text-center">
          <p className="mb-4 text-red-500 dark:text-red-400">
            {t("crud.message_template.toast.load_error")}
          </p>
          <Button onClick={() => refetch()} variant="primary">
            {t("common.retry")}
          </Button>
        </div>
      ) : templates.length === 0 ? (
        <div className="py-12 text-center">
          <p className="text-lg text-gray-500 dark:text-gray-400">
            {t("crud.message_template.list.empty.title")}
          </p>
          <p className="mt-1 text-sm text-gray-400 dark:text-gray-500">
            {page > 1
              ? t("crud.message_template.list.empty.page")
              : t("crud.message_template.list.empty.hint")}
          </p>
        </div>
      ) : (
        <div className="overflow-hidden rounded-lg bg-white dark:bg-gray-900">
          <div className="overflow-x-auto">
            <Table className="w-full">
              <TableHeader className="bg-gray-50 dark:bg-gray-800">
                <TableRow>
                  <TableCell
                    isHeader
                    className="px-6 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400"
                  >
                    {t("crud.message_template.list.header.name")}
                  </TableCell>
                  <TableCell
                    isHeader
                    className="px-6 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400"
                  >
                    {t("crud.message_template.list.header.type")}
                  </TableCell>
                  <TableCell
                    isHeader
                    className="px-6 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400"
                  >
                    {t("crud.message_template.list.header.status")}
                  </TableCell>
                  <TableCell
                    isHeader
                    className="px-6 py-3 text-center text-xs font-medium uppercase tracking-wider text-gray-500 dark:text-gray-400"
                  >
                    {t("crud.common.action")}
                  </TableCell>
                </TableRow>
              </TableHeader>

              <TableBody className="divide-y divide-gray-200 bg-white dark:divide-gray-700 dark:bg-gray-900">
                {templates.map(template => (
                  <TableRow
                    key={template.id}
                    className="hover:bg-gray-50 dark:hover:bg-gray-800"
                  >
                    <TableCell className="px-6 py-4 text-sm font-medium text-gray-900 dark:text-white">
                      {template.name || "-"}
                    </TableCell>
                    <TableCell className="px-6 py-4 text-sm text-gray-700 dark:text-gray-300">
                      {capitalizeWords(template.type) || "-"}
                    </TableCell>
                    <TableCell className="px-6 py-4 text-sm">
                      <StatusBadge active={template.active} />
                    </TableCell>
                    <TableCell className="px-6 py-4 text-center">
                      <div className="flex flex-wrap items-center justify-center gap-2">
                        <Button
                          size="xs"
                          variant="outline-info"
                          onClick={() => setViewTemplateId(template.id)}
                          title={t("crud.message_template.action.view")}
                          ariaLabel={t("crud.message_template.action.view")}
                        >
                          <EyeIcon className="h-4 w-4 fill-current" />
                          {t("crud.message_template.action.view")}
                        </Button>

                        <PermissionGate permission={MANAGE_PERMISSION}>
                          <Button
                            size="xs"
                            variant="warning"
                            onClick={() => openEdit(template)}
                            title={t("crud.message_template.action.edit")}
                            ariaLabel={t("crud.message_template.action.edit")}
                          >
                            <PencilIcon className="h-4 w-4" />
                            {t("crud.message_template.action.edit")}
                          </Button>
                        </PermissionGate>

                        <PermissionGate permission={DELETE_PERMISSION}>
                          <Button
                            size="xs"
                            variant="outline-error"
                            onClick={() => setDeleteTarget({ id: template.id, name: template.name })}
                            title={t("crud.message_template.action.delete")}
                            ariaLabel={t("crud.message_template.action.delete")}
                          >
                            <TrashBinIcon className="h-4 w-4" />
                            {t("crud.message_template.action.delete")}
                          </Button>
                        </PermissionGate>
                      </div>
                    </TableCell>
                  </TableRow>
                ))}
              </TableBody>
            </Table>
          </div>
        </div>
      )}

      {!isLoading && !isError && totalRecords > 0 && (
        <div className="mt-4">
          <Pagination
            endEntry={Math.min(pageStart + templates.length, totalRecords)}
            pagination={{ page, pageSize, total: totalRecords }}
            startEntry={templates.length > 0 ? pageStart + 1 : 0}
            totalPages={totals.totalPage}
            onPageChange={handlePageChange}
            onPageSizeChange={handlePageSizeChange}
          />
        </div>
      )}

      <ToastContainer toasts={toasts} onRemove={removeToast} />

      {formMode && (
        <MessageTemplateFormModal
          // Remount per target so the form never carries the previous template's
          // fields (or its "already populated" flag) into a different record.
          key={`${formMode}-${formTemplateId ?? "new"}`}
          mode={formMode}
          templateId={formTemplateId}
          // Kinds already in use, so the picker keeps offering them even if this
          // module's own list does not mention them.
          availableTypes={Array.from(new Set(templates.map((template) => template.type)))}
          onClose={closeForm}
          onSaved={handleSaved}
          onDelete={openDeleteFromForm}
          onError={handleError}
        />
      )}

      {viewTemplateId && (
        <MessageTemplateViewModal
          templateId={viewTemplateId}
          onClose={() => setViewTemplateId(null)}
          onEdit={() => openEditFromView(viewTemplateId)}
        />
      )}

      {deleteTarget && (
        <MessageTemplateDeleteDialog
          template={deleteTarget}
          onClose={() => setDeleteTarget(null)}
          onDeleted={handleDeleted}
          onError={handleError}
        />
      )}
    </div>
  );
};

export default MessageTemplateManagement;
