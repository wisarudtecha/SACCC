// src/cms/components/crm/stores/StoreView.tsx
"use client"

import { useCallback, useMemo, useRef, useState } from "react";
import { ExternalLink, Upload } from "lucide-react";
import { ToastContainer } from "@/core/components/crud/ToastContainer";
import { usePermissions } from "@/core/hooks/usePermissions";
import { useToast, type UseToastResult } from "@/core/hooks/useToast";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useReadInventoryStockQuery } from "@/cms/store/api/inventoryStockApi";
import { useReadProductStockQuery } from "@/cms/store/api/productStockApi";
import {
  useReadStoreQuery,
  useCreateStoreMutation,
  useUpdateStoreMutation,
  useDeleteStoreMutation
} from "@/cms/store/api/storeApi";
import {
  useCreateCountryMutation,
  useCreateProvinceMutation,
  useCreateDistrictMutation
} from "@/cms/store/api/area";
import { invalidateOrgBoundaryData } from "@/cms/components/case/createCase/map/boundaries/boundarySource";
import { formatNumberWithComma } from "@/cms/utils/productHelper";
import { isApiSuccess, resolveApiError, resolveApiMessage } from "@/cms/utils/apiResponse";
import { useStoreDistrictOptions } from "@/cms/hooks/useStoreDistrictOptions";
import { useStoreLookups } from "@/cms/hooks/useStoreLookups";
import type { Column, ViewFilterConfig } from "@/cms/types/product";
import type { Store, StoreQueryParams } from "@/cms/types/store";
import type { StoreFormValues } from "@/cms/utils/storePayload";
import { toStoreWritePayload, toStoreCreateInput } from "@/cms/utils/storePayload";
import { storeDistrictValue } from "@/cms/utils/storeDistrictOptions";
import { buildStoreCountryOptions, buildStoreProvinceOptions } from "@/cms/utils/storeAreaOptions";
import { toStoreAreaCreateRequest, type StoreAreaDraft, type StoreAreaLevel } from "@/cms/utils/storeAreaCreate";
import Badge from "@/core/components/ui/badge/Badge";
import Button from "@/core/components/ui/button/Button";
import type { DetailExtraTab } from "@/cms/components/crm/DetailModal";
import StoreFormModal from "@/cms/components/crm/stores/form/StoreFormModal";
import StoreAreaCreateModal, { type StoreAreaCreateSeed } from "@/cms/components/crm/stores/form/StoreAreaCreateModal";
import StoreStockModal, { StoreStockTab } from "@/cms/components/crm/stores/StoreStockModal";
import StoreDetailExtension from "@/cms/components/crm/stores/StoreDetailExtension";
import StoreLoopEmailExtension from "@/cms/components/crm/stores/StoreLoopEmailExtension";
import StoreImportModal from "@/cms/components/crm/stores/import/StoreImportModal";
import LoopEmailImportModal from "@/cms/components/crm/stores/import/LoopEmailImportModal";
import View from "@/cms/components/crm/View";

// GetListStore's response type carries no record count (no totalRecords/totalFiltered), and
// asking the BFF for those fields fails the whole query. Without a count View cannot render
// numbered pages, so the whole filtered set is fetched once and paged in the browser instead.
// Stores are master data - a handful of rows - and BrandView already works the same way.
const ALL_RECORDS_LENGTH = 10000;

/**
 * The keys of `StoreQueryParams` that the BFF's `ListDataInput` also carries.
 *
 * `View`'s filter UI always writes its value into the query object (`onQueryChange`), and
 * that object is merged verbatim into the GraphQL `input`, so a key the schema does not know
 * fails the WHOLE list with `BAD_USER_INPUT` - which is why the request is built from this
 * allow-list rather than from the query object as-is.
 *
 * This list is the intersection of `StoreQueryParams` with `ListDataInput`. Do not extend it
 * without reading the schema - adding a key here sends it to the API.
 */
const API_SAFE_KEYS = ["start", "length", "search", "active", "orderBy", "direction"] as const;

// ProductView and InventoryView already read the full stock set with exactly these arguments.
// baseApi keys its cache on `${endpointName}-${JSON.stringify(queryArgs)}`, so matching them
// byte for byte reuses their cache entry instead of firing a second pair of large requests.
const STOCK_QUERY = { start: 0, length: 10000 };

// Units held at one store, split the way the sidebar and permissions already split the domain.
interface StoreStockTotals {
  productUnits: number;
  partUnits: number;
}

const EMPTY_TOTALS: StoreStockTotals = { productUnits: 0, partUnits: 0 };

/**
 * The detail modal's extension, as a module-level function so its identity never changes.
 *
 * The columns stay exactly as they were - the list must not grow (ruling: the new attributes are
 * an extension of the form and the detail view, never of the table) - and everything the columns
 * do not carry is rendered below them by `StoreDetailExtension`.
 */
const renderStoreDetailExtra = (store: Store) => <StoreDetailExtension store={store} />;

/**
 * The detail modal's third tab, as a module-level function so its identity never changes.
 *
 * Loop Email is its own tab here for the same reason it is its own tab in the form: it is a
 * mail-routing block, not an attribute of the store.
 */
const renderStoreLoopEmailDetail = (store: Store) => <StoreLoopEmailExtension store={store} />;

/**
 * Everything the store form needs that is not a store row.
 */
interface StoreFormContainerProps {
  /** The screen owns the toast surface; the create dialog reports through it. */
  addToast: UseToastResult["addToast"];
  cancelLabel: string;
  loading: boolean;
  store: Store | null;
  submitLabel: string;
  title: string;
  onCancel: () => void;
  onSubmit: (values: StoreFormValues) => void | Promise<void>;
}

/**
 * The wrapper the two store-form hooks live in, and the reason it exists (ruling R16):
 * `useStoreDistrictOptions` reaches `useOrgAreaTrees`, which fetches countries, provinces and up to
 * 20 000 districts for the whole organisation, and the Store list must not pay for data only the
 * modal displays. Mounted under `{showForm && …}`, those queries run when the form opens and stop
 * when it closes - the same mount pattern the screen already uses for `StoreStockModal`. It also
 * means the modal unmounts on close, so its draft re-seeding cannot matter while it is off screen.
 *
 * It also owns the inline Area create dialog, because that is a WRITE and `StoreFormModal` is
 * deliberately query-free (decision D4). Keeping the mutation here is what lets the form stay a
 * pure component that renders with no Provider at all.
 *
 * `store` is passed straight through as the state value: the modal re-seeds its draft whenever that
 * prop's identity changes, so an object built here would re-seed on every render.
 */
const StoreFormContainer = ({
  addToast,
  cancelLabel,
  loading,
  store,
  submitLabel,
  title,
  onCancel,
  onSubmit
}: StoreFormContainerProps) => {
  const { language, t } = useTranslation();
  const permissions = usePermissions();

  const {
    options: districtOptions,
    trees,
    isLoading: isLoadingDistricts,
    isError: isDistrictAreaError
  } = useStoreDistrictOptions();
  const lookups = useStoreLookups();

  const [createCountry] = useCreateCountryMutation();
  const [createProvince] = useCreateProvinceMutation();
  const [createDistrict] = useCreateDistrictMutation();

  /** `null` = the create dialog is closed. Its identity is what re-seeds the dialog. */
  const [createSeed, setCreateSeed] = useState<StoreAreaCreateSeed | null>(null);
  const [createLoading, setCreateLoading] = useState(false);
  /** The server's own refusal, rendered inside the dialog. Never invented client-side. */
  const [createError, setCreateError] = useState("");
  /**
   * A district the create dialog just added, waiting for the refetched option list to contain it.
   * `StoreFormModal` applies it and reports back, so the pending value never outlives a selection.
   */
  const [pendingDistrict, setPendingDistrict] = useState<string | null>(null);

  /** A counter, not a timestamp: two opens in the same millisecond must still re-seed the draft. */
  const createRequestId = useRef(0);

  // The same gate Area Management puts in front of the same three writes.
  const canCreateArea = permissions.hasAnyPermission(["area.create", "area.update"]);

  // Memoised against `trees` (a stable object owned by `useOrgAreaTrees`) so the dialog is never
  // handed a fresh array by an unrelated re-render.
  const countryOptions = useMemo(() => buildStoreCountryOptions(trees, language), [trees, language]);
  const provinceOptions = useMemo(() => buildStoreProvinceOptions(trees, language), [trees, language]);

  const openCreateDialog = useCallback(
    (level: StoreAreaLevel, parents?: { countryId?: string; provId?: string }) => {
      createRequestId.current += 1;
      setCreateError("");
      setCreateSeed({
        level,
        countryId: parents?.countryId ?? "",
        provId: parents?.provId ?? "",
        requestId: createRequestId.current
      });
    },
    []
  );

  const handleCreateRequested = useCallback(() => openCreateDialog("district"), [openCreateDialog]);

  const handleCreateCancel = useCallback(() => {
    setCreateSeed(null);
    setCreateError("");
  }, []);

  const handleDistrictApplied = useCallback(() => setPendingDistrict(null), []);

  /**
   * Creates the Area record the picker could not find.
   *
   * The permission is re-checked here rather than trusted from the render that hid the button:
   * the affordance and the write are two different decisions, and only the second one is
   * security-relevant (Area Management re-checks at exactly the same place).
   *
   * After a create the dialog either closes (a district - the store form selects it as soon as it
   * exists) or reopens one level DOWN with the new record preselected, because the store still
   * needs a district: creating a province and then having to find it by hand is the dead end this
   * whole flow exists to remove.
   */
  const handleAreaCreate = useCallback(async (draft: StoreAreaDraft) => {
    if (!permissions.hasAnyPermission(["area.create", "area.update"])) {
      setCreateError(t("crud.common.permission_denied"));
      return;
    }

    const request = toStoreAreaCreateRequest(draft);

    setCreateLoading(true);
    setCreateError("");

    try {
      const response = request.level === "country"
        ? await createCountry(request.data).unwrap()
        : request.level === "province"
          ? await createProvince(request.data).unwrap()
          : await createDistrict(request.data).unwrap();

      // A business failure arrives as HTTP 200 with `status: "-1"`, which is truthy - the
      // envelope's own verdict decides, never the presence of a payload.
      if (!isApiSuccess(response)) {
        throw new Error(resolveApiError(response, t("errors.unknownApi")));
      }

      addToast("success", resolveApiMessage(response, t(`crud.area.action.${request.level}.create.success`)));

      // The case maps cache the org's boundary geometry for the session, so a record created here
      // would exist while every map kept drawing the hierarchy from before it.
      invalidateOrgBoundaryData();

      setCreateSeed(null);

      // An INACTIVE record is filtered out of every picker (`buildStoreDistrictOptions` and the
      // country/province builders skip it), so walking down to it - or selecting it - would land
      // the admin on an empty control with no explanation. The write still happened, so say so
      // and stop: activating it is a decision made in Area Management, not a hidden default here.
      if (!request.data.active) {
        addToast("warning", t("crud.store.form.area_create.inactive_created"));
        return;
      }

      if (request.level === "district") {
        // Selected by `StoreFormModal` once the refetched list contains it - the option list is a
        // query result, so the value cannot be selected at the instant it is created.
        setPendingDistrict(
          storeDistrictValue(request.data.countryId, request.data.provId, request.data.distId)
        );
        return;
      }

      if (request.level === "province") {
        openCreateDialog("district", {
          countryId: request.data.countryId,
          provId: request.data.provId
        });
        return;
      }

      openCreateDialog("province", { countryId: request.data.countryId });
    }
    catch (error) {
      setCreateError(resolveApiError(error, t(`crud.area.action.${request.level}.create.error`)));
    }
    finally {
      setCreateLoading(false);
    }
  }, [permissions, addToast, createCountry, createProvince, createDistrict, openCreateDialog, t]);

  return (
    <>
      <StoreFormModal
        canCreateDistrict={canCreateArea}
        cancelLabel={cancelLabel}
        areaTrees={trees}
        districtOptions={districtOptions}
        districtOptionsError={isDistrictAreaError}
        districtOptionsLoading={isLoadingDistricts}
        districtToApply={pendingDistrict}
        loading={loading}
        lookups={lookups}
        open
        store={store}
        submitLabel={submitLabel}
        title={title}
        onCancel={onCancel}
        onCreateDistrictRequested={canCreateArea ? handleCreateRequested : undefined}
        onDistrictApplied={handleDistrictApplied}
        onSubmit={onSubmit}
      />

      {/* A SIBLING of the form modal, never a child: `StoreFormModal` renders a real <form>, and a
          nested form is invalid HTML whose submit would bubble into the store's own save. */}
      {createSeed && (
        <StoreAreaCreateModal
          countryOptions={countryOptions}
          errorMessage={createError}
          loading={createLoading}
          open
          provinceOptions={provinceOptions}
          seed={createSeed}
          onCancel={handleCreateCancel}
          onSubmit={handleAreaCreate}
        />
      )}
    </>
  );
};

const StoreView = () => {
  const { language, t } = useTranslation();
  const { toasts, addToast, removeToast } = useToast();
  const permissions = usePermissions();

  // Nothing on the LIST reads the lookup lists any more: the store-format filter went with the
  // column, and the form reads its own lists inside `StoreFormContainer` (which is also what keeps
  // the Area tree - up to 20 000 rows - behind the form being open, ruling R20).

  // State management
  const [showForm, setShowForm] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [stockDetail, setStockDetail] = useState<{ store: Store; tab: StoreStockTab } | null>(null);
  // Bulk import from an .xlsx/.csv file - see ./import/StoreImportModal.
  const [showImportStore, setShowImportStore] = useState(false);
  // The Loop Email upload - a different endpoint and a different result panel, so its
  // own dialog rather than a mode of the one above.
  const [showImportLoopEmail, setShowImportLoopEmail] = useState(false);

  // API hooks
  const initialQuery: StoreQueryParams = {
    start: 0,
    length: 10,
    search: undefined,
    active: undefined
  };

  const [query, setQuery] = useState<StoreQueryParams>(initialQuery);

  // Only the keys the API accepts, so a filter View wrote into `query` cannot reach the
  // GraphQL `input` and fail the list - see `API_SAFE_KEYS`.
  const apiQuery = useMemo(
    () => Object.fromEntries(
      Object.entries(query).filter(([key]) => (API_SAFE_KEYS as readonly string[]).includes(key))
    ) as unknown as StoreQueryParams,
    [query]
  );

  // `active` is a real `ListDataInput` field, so the server is the only filter this screen uses -
  // exactly as it was before the store attributes landed. Nothing is filtered in the browser.
  const {
    data: storeData,
    isLoading: isLoadingStores,
    refetch: refetchStores
  } = useReadStoreQuery({
    ...apiQuery,
    start: 0,
    length: ALL_RECORDS_LENGTH
  });

  const { data: productStockData } = useReadProductStockQuery(STOCK_QUERY);
  const { data: inventoryStockData } = useReadInventoryStockQuery(STOCK_QUERY);

  const [createStore, { isLoading: isCreating }] = useCreateStoreMutation();
  const [updateStore, { isLoading: isUpdating }] = useUpdateStoreMutation();
  const [deleteStore, { isLoading: isDeleting }] = useDeleteStoreMutation();

  // Extract data
  const allStores = useMemo(() => storeData?.data || [], [storeData]);
  const productStock = useMemo(() => productStockData?.data || [], [productStockData]);
  const inventoryStock = useMemo(() => inventoryStockData?.data || [], [inventoryStockData]);

  // The rows for the page View is currently showing. Paging stays in the browser because the
  // list endpoint returns no record count.
  const stores = useMemo(
    () => allStores.slice(query.start, query.start + query.length),
    [allStores, query.start, query.length]
  );

  // Combined loading state
  const loading = isLoadingStores || isCreating || isUpdating || isDeleting;

  const canViewStock = permissions.hasPermission("product_stock.view");

  // Roll both stock sets up per store in one pass so a row lookup stays O(1).
  const stockTotals = useMemo(() => {
    const totals = new Map<string, StoreStockTotals>();

    const addUnits = (storeId: string | undefined, key: keyof StoreStockTotals, quantity: number) => {
      if (!storeId) {
        return;
      }
      const current = totals.get(storeId) || { ...EMPTY_TOTALS };
      totals.set(storeId, { ...current, [key]: current[key] + (quantity || 0) });
    };

    productStock.forEach(stock => addUnits(stock.store?.storeId, "productUnits", stock.quantity));
    inventoryStock.forEach(stock => addUnits(stock.store?.storeId, "partUnits", stock.quantity));

    return totals;
  }, [productStock, inventoryStock]);

  // Renders one of the two stock totals plus its drill-down trigger.
  const renderStockCell = (store: Store, key: keyof StoreStockTotals, tab: StoreStockTab) => {
    if (!canViewStock) {
      return null;
    }

    const totals = stockTotals.get(store.storeId) || EMPTY_TOTALS;

    return (
      <div className="flex items-center gap-2">
        {/* A whole-store total is not comparable against LOW_STOCK_THRESHOLD, which is a
            per-item figure, so this stays a plain count. The stock status badge lives in
            StoreStockModal, where it applies per item. */}
        <span>{formatNumberWithComma(totals[key])}</span>

        <button
          className="p-0 text-blue-500 hover:text-blue-700"
          onClick={() => setStockDetail({ store, tab })}
        >
          <ExternalLink className="h-4 w-4" />
        </button>
      </div>
    );
  };

  // Column configuration for table/list view.
  // Sorting stays off: View.handleSort emits sortBy/sortDirection, which StoreQueryParams does
  // not carry (it has orderBy/direction) and the BFF does not document for /store.
  const columns: Column<Store>[] = useMemo(() => [
    {
      key: "name",
      label: t("crud.store.list.header.name"),
      sortable: false,
      width: "min-w-64",
      align: "left",
      colSpan: 2,
      // Not ItemList: that renders an attachment avatar and Store carries no attachment.
      render: store => (
        <span className="font-medium line-clamp-2">
          {language === "th" ? store.th : store.en}
        </span>
      )
    },
    {
      key: "discount",
      label: t("crud.store.list.header.discount"),
      sortable: false,
      width: "w-28",
      align: "left",
      colSpan: 1,
      render: store => `${formatNumberWithComma(store.discount || 0)}%`
    },
    {
      key: "productUnits",
      label: t("crud.store.list.header.products"),
      sortable: false,
      width: "w-32",
      align: "left",
      colSpan: 1,
      render: store => renderStockCell(store, "productUnits", "products")
    },
    {
      key: "partUnits",
      label: t("crud.store.list.header.parts"),
      sortable: false,
      width: "w-32",
      align: "left",
      colSpan: 1,
      render: store => renderStockCell(store, "partUnits", "parts")
    },
    {
      key: "active",
      label: t("crud.store.list.header.status"),
      sortable: false,
      width: "w-32",
      align: "right",
      colSpan: 1,
      render: store => (
        <Badge color={store.active ? "success" : "error"} className="text-xs">
          {store.active ? t("common.active") : t("common.inactive")}
        </Badge>
      )
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  ], [language, t, stockTotals, canViewStock]);

  // Exactly the filter this screen has always had: `active`, which is a real `ListDataInput`
  // field and therefore applied by the server. The store-format filter that came with the store
  // attributes is gone with the column - the list looks the way it did before that feature.
  const filters: ViewFilterConfig[] = [
    {
      key: "active",
      label: t("common.status"),
      type: "radio",
      options: [
        { label: t("common.active"), value: true },
        { label: t("common.inactive"), value: false }
      ]
    }
  ];

  // Handle form submission (Create or Update)
  const handleSubmit = async (values: StoreFormValues) => {
    try {
      let response;

      if (editingStore) {
        // Update keeps the four legacy keys: the backend has not confirmed UpdateStore's shape yet,
        // so `toStoreWritePayload` stays the gate it has always been.
        response = await updateStore({
          storeId: editingStore.storeId,
          data: toStoreWritePayload(values)
        }).unwrap();

        if (response?.status) {
          addToast("success", response?.message || t("crud.common.form.action.update.success").replace("_ENTITY_", t("crud.store.name")));
          setShowForm(false);
          setEditingStore(null);
          refetchStores();
        }
        else {
          addToast("error", response?.message || t("crud.common.form.action.update.error").replace("_ENTITY_", t("crud.store.name")));
        }
      }
      else {
        // Create sends the BFF's own field names: StoreInput accepts them now (verified against the
        // live schema on 2026-12-03) - see `toStoreCreateInput`.
        response = await createStore(toStoreCreateInput(values)).unwrap();

        if (response?.status) {
          addToast("success", response?.message || t("crud.common.form.action.create.success").replace("_ENTITY_", t("crud.store.name")));
          setShowForm(false);
          refetchStores();
        }
        else {
          addToast("error", response?.message || t("crud.common.form.action.create.error").replace("_ENTITY_", t("crud.store.name")));
        }
      }
    }
    catch (error: unknown) {
      console.error("Submit error:", error);
      addToast("error", (error as { data?: { message?: string } })?.data?.message || `Operation failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  // Handle store deletion
  const handleDelete = async (store: Store) => {
    try {
      const response = await deleteStore(store.storeId).unwrap();

      if (response?.status) {
        addToast("success", response?.message || t("crud.common.form.action.delete.success").replace("_ENTITY_", t("crud.store.name")));
        refetchStores();
      }
      else {
        addToast("error", response?.message || t("crud.common.form.action.delete.error").replace("_ENTITY_", t("crud.store.name")));
      }
    }
    catch (error: unknown) {
      console.error("Delete error:", error);
      addToast("error", (error as { data?: { message?: string } })?.data?.message || `Delete failed: ${error instanceof Error ? error.message : String(error)}`);
    }
  };

  // Handle edit action
  const handleEdit = (store: Store) => {
    setEditingStore(store);
    setShowForm(true);
  };

  /**
   * The two import actions the team asked to see on the list.
   *
   * They are DIFFERENT operations, not two ways into one:
   *   - "Import Loop Email" uploads the TO/CC addresses to `BulkUpdateStoreEmail`. It only
   *     touches stores that already exist and reports the districts it could not match;
   *   - "Import Store" uploads the store roster to `ImportStore`, which creates and
   *     updates stores themselves.
   *
   * Each opens its own dialog (`./import/LoopEmailImportModal`,
   * `./import/StoreImportModal`), and both mutations invalidate the "Store" tag, so the
   * list refreshes by itself after either one.
   */
  const importActions = (
    <>
      <Button
        variant="outline"
        size="sm"
        startIcon={<Upload className="w-4 h-4" />}
        onClick={() => setShowImportLoopEmail(true)}
      >
        {t("crud.store.importLoopEmail")}
      </Button>

      <Button
        variant="outline"
        size="sm"
        startIcon={<Upload className="w-4 h-4" />}
        onClick={() => setShowImportStore(true)}
      >
        {t("crud.store.importStore")}
      </Button>
    </>
  );

  /** The detail modal's tabs: the column grid, the attribute sections, then Loop Email. */
  const detailTabs: DetailExtraTab<Store>[] = [
    {
      id: "loopEmail",
      label: t("crud.store.form.tab.loopEmail"),
      render: renderStoreLoopEmailDetail
    }
  ];

  return (
    <>
      <View
        columns={columns}
        createLabel={t("crud.common.create").replace("_ENTITY_", t("crud.store.name"))}
        data={stores}
        detailExtra={renderStoreDetailExtra}
        detailExtraTabLabel={t("crud.store.form.tab.additional")}
        detailExtraTabs={detailTabs}
        detailTabLabel={t("crud.store.form.tab.general")}
        headerActions={importActions}
        // No browser-side filtering on this screen, so both counts are the same set View pages
        // through.
        filtered={allStores.length}
        filters={filters}
        initialQuery={initialQuery as unknown as Record<string, unknown>}
        loading={loading}
        permissionModule="product"
        query={query as unknown as Record<string, unknown>}
        title={t("crud.store.name")}
        total={allStores.length}
        onAdd={() => {
          setEditingStore(null);
          setShowForm(true);
        }}
        onDelete={handleDelete}
        onEdit={handleEdit}
        onQueryChange={newQuery => setQuery(newQuery as unknown as StoreQueryParams)}
        onView={() => {
          // Viewing is handled by the DetailModal inside View
        }}
      />

      {/* Form Modal. Mounted only while it is open, which is what keeps the Area lookups from
          running on every visit to the list - see `StoreFormContainer`. */}
      {showForm && (
        <StoreFormContainer
          addToast={addToast}
          cancelLabel={t("crud.common.form.action.cancel")}
          loading={loading}
          store={editingStore}
          submitLabel={`${(editingStore
            ? t("common.update_entity")
            : t("crud.common.create")
          ).replace("_ENTITY_", t("crud.store.name"))}`}
          title={`${(editingStore
            ? t("common.edit_entity")
            : t("crud.common.create")
          ).replace("_ENTITY_", t("crud.store.name"))}`}
          onCancel={() => {
            setShowForm(false);
            setEditingStore(null);
          }}
          onSubmit={handleSubmit}
        />
      )}

      {/* Per-store stock breakdown */}
      {stockDetail && (
        <StoreStockModal
          initialTab={stockDetail.tab}
          inventoryStock={inventoryStock}
          open={!!stockDetail}
          productStock={productStock}
          store={stockDetail.store}
          onClose={() => setStockDetail(null)}
        />
      )}

      {/* Bulk import from an .xlsx/.csv file. The mutation invalidates the "Store" tag,
          so the list refetches on its own; there is no second cache to clear here (the
          tag is what Area's screen needed an extra refresh for its boundary data). */}
      <StoreImportModal
        isOpen={showImportStore}
        onClose={() => setShowImportStore(false)}
        onSuccess={message => addToast("success", message)}
        onError={message => addToast("error", message)}
      />

      {/* The Loop Email upload: same shared dialog, different endpoint and result. */}
      <LoopEmailImportModal
        isOpen={showImportLoopEmail}
        onClose={() => setShowImportLoopEmail(false)}
        onSuccess={message => addToast("success", message)}
        onError={message => addToast("error", message)}
      />

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </>
  );
};

export default StoreView;
