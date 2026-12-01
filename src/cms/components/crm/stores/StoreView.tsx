// src/cms/components/crm/stores/StoreView.tsx
"use client"

import { useMemo, useState } from "react";
import { ExternalLink } from "lucide-react";
import { ToastContainer } from "@/core/components/crud/ToastContainer";
import { usePermissions } from "@/core/hooks/usePermissions";
import { useToast } from "@/core/hooks/useToast";
import { useTranslation } from "@/core/hooks/useTranslation";
import { useReadInventoryStockQuery } from "@/cms/store/api/inventoryStockApi";
import { useReadProductStockQuery } from "@/cms/store/api/productStockApi";
import {
  useReadStoreQuery,
  useCreateStoreMutation,
  useUpdateStoreMutation,
  useDeleteStoreMutation
} from "@/cms/store/api/storeApi";
import { formatNumberWithComma } from "@/cms/utils/productHelper";
import { useStoreDistrictOptions } from "@/cms/hooks/useStoreDistrictOptions";
import { useStoreLookups } from "@/cms/hooks/useStoreLookups";
import type { Column, ViewFilterConfig } from "@/cms/types/product";
import type { Store, StoreQueryParams } from "@/cms/types/store";
import { filterStores, type StoreListFilterState } from "@/cms/utils/storeListFilters";
import { STORE_WRITE_MODE } from "@/cms/utils/storeAttributeContract";
import type { StoreFormValues } from "@/cms/utils/storePayload";
import { toStoreWritePayload } from "@/cms/utils/storePayload";
import Badge from "@/core/components/ui/badge/Badge";
import StoreFormModal from "@/cms/components/crm/stores/form/StoreFormModal";
import StoreStockModal, { StoreStockTab } from "@/cms/components/crm/stores/StoreStockModal";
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
 * fails the WHOLE list with `BAD_USER_INPUT`. `zone` and `storeFormat` are screen-local
 * filters with no `ListDataInput` field, which is why the screen keeps two objects: `query`
 * for View and `apiQuery` for the request.
 *
 * This list is the intersection of `StoreQueryParams` with `ListDataInput`. Do not extend it
 * without reading the schema - adding a key here sends it to the API.
 */
const API_SAFE_KEYS = ["start", "length", "search", "active", "orderBy", "direction"] as const;

/**
 * The screen's query: the API contract plus the filters that only exist in the browser.
 *
 * `zone`/`storeFormat` are deliberately NOT added to `StoreQueryParams` - that type is the
 * request contract, and these keys would fail every list query if they ever reached it.
 */
type StoreViewQuery = StoreQueryParams & Pick<StoreListFilterState, "zone" | "storeFormat">;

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
 * Everything the store form needs that is not a store row.
 */
interface StoreFormContainerProps {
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
 * `store` is passed straight through as the state value: the modal re-seeds its draft whenever that
 * prop's identity changes, so an object built here would re-seed on every render.
 */
const StoreFormContainer = ({
  cancelLabel,
  loading,
  store,
  submitLabel,
  title,
  onCancel,
  onSubmit
}: StoreFormContainerProps) => {
  const {
    options: districtOptions,
    isLoading: isLoadingDistricts,
    isError: isDistrictAreaError
  } = useStoreDistrictOptions();
  const lookups = useStoreLookups();

  return (
    <StoreFormModal
      cancelLabel={cancelLabel}
      districtOptions={districtOptions}
      districtOptionsError={isDistrictAreaError}
      districtOptionsLoading={isLoadingDistricts}
      loading={loading}
      lookups={lookups}
      open
      store={store}
      submitLabel={submitLabel}
      title={title}
      onCancel={onCancel}
      onSubmit={onSubmit}
    />
  );
};

const StoreView = () => {
  const { language, t } = useTranslation();
  const { toasts, addToast, removeToast } = useToast();
  const permissions = usePermissions();

  // Module constants - no request, which is why the list can offer these two filters for
  // free. The district lookups are NOT read here: they reach the whole Area tree, and
  // ruling R20 keeps them behind the form being open (`StoreFormContainer`).
  const lookups = useStoreLookups();

  // State management
  const [showForm, setShowForm] = useState(false);
  const [editingStore, setEditingStore] = useState<Store | null>(null);
  const [stockDetail, setStockDetail] = useState<{ store: Store; tab: StoreStockTab } | null>(null);

  // API hooks
  const initialQuery: StoreViewQuery = {
    start: 0,
    length: 10,
    search: undefined,
    active: undefined
  };

  const [query, setQuery] = useState<StoreViewQuery>(initialQuery);

  // Only the keys the API accepts, so a filter View wrote into `query` cannot reach the
  // GraphQL `input` and fail the list - see `API_SAFE_KEYS`.
  const apiQuery = useMemo(
    () => Object.fromEntries(
      Object.entries(query).filter(([key]) => (API_SAFE_KEYS as readonly string[]).includes(key))
    ) as unknown as StoreQueryParams,
    [query]
  );

  // `active` stays a server filter: it is a real `ListDataInput` field and travels in
  // `apiQuery`. Only the store format and the zone are filtered in the browser.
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

  // Filter the whole set BEFORE paging it. Slicing first would leave page 2 showing rows the
  // filter excludes, which is exactly the bug this order exists to avoid.
  const filteredStores = useMemo(
    () => filterStores(allStores, { zone: query.zone, storeFormat: query.storeFormat }),
    [allStores, query.zone, query.storeFormat]
  );

  // The rows for the page View is currently showing
  const stores = useMemo(
    () => filteredStores.slice(query.start, query.start + query.length),
    [filteredStores, query.start, query.length]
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
      key: "storeFormat",
      label: t("crud.store.list.header.storeFormat"),
      sortable: false,
      width: "w-32",
      align: "left",
      colSpan: 1,
      render: store => store.storeFormat || "-"
    },
    {
      key: "zone",
      label: t("crud.store.list.header.zone"),
      sortable: false,
      width: "w-32",
      align: "left",
      colSpan: 1,
      render: store => store.zone || "-"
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

  // `active` is the one filter the server applies (real `ListDataInput` field). The other two
  // are matched in the browser by `filterStores`, from the same lookup lists the form uses, so
  // the options here are exactly the values a store record can hold.
  //
  // But no record holds either of them yet: `storeFormat` and `zone` only start persisting when
  // `STORE_WRITE_MODE` says "live", so today every option matches nothing - choosing one empties
  // the table and reads as data loss. The form's equivalent inputs are disabled for exactly this
  // reason (R12); these two are withheld behind the same constant, and the note below says why.
  // `View` offers no disabled filter state, and hiding is what the ruling allows; the columns stay,
  // because an always-"-" column reads as "not captured yet", which is true.
  const attributesEnabled = STORE_WRITE_MODE === "live";

  const filters: ViewFilterConfig[] = [
    {
      key: "active",
      label: t("common.status"),
      type: "radio",
      options: [
        { label: t("common.active"), value: true },
        { label: t("common.inactive"), value: false }
      ]
    },
    ...(attributesEnabled
      ? [
        {
          key: "storeFormat",
          label: t("crud.store.list.header.storeFormat"),
          type: "select" as const,
          options: lookups.storeFormats.map(option => ({ label: option.label, value: option.value }))
        },
        {
          key: "zone",
          label: t("crud.store.list.header.zone"),
          type: "select" as const,
          options: lookups.storeZones.map(option => ({ label: option.label, value: option.value }))
        }
      ]
      : [])
  ];

  // Handle form submission (Create or Update)
  const handleSubmit = async (values: StoreFormValues) => {
    try {
      // The modal hands over form values; the request body is the payload builder's job, so the
      // four legacy keys stay the only thing sent while STORE_WRITE_MODE is "pending-backend".
      const payload = toStoreWritePayload(values);

      let response;

      if (editingStore) {
        // Update existing store
        response = await updateStore({
          storeId: editingStore.storeId,
          data: payload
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
        // Create new store
        response = await createStore(payload).unwrap();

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

  return (
    <>
      {/* Why the two attribute filters are missing, from the same constant that withholds them -
          an unexplained absence reads as a broken screen. */}
      {!attributesEnabled && (
        <p
          role="note"
          className="mb-4 rounded-lg border border-warning-300 bg-warning-50 px-4 py-3 text-sm text-warning-700 dark:border-warning-500/40 dark:bg-warning-500/10 dark:text-warning-400"
        >
          {t("crud.store.list.filters_pending_backend")}
        </p>
      )}

      <View
        columns={columns}
        createLabel={t("crud.common.create").replace("_ENTITY_", t("crud.store.name"))}
        data={stores}
        // Both counts describe the same set: the rows left after the browser-side filters,
        // which is what View pages through. The raw count would let View draw a page the
        // filter has emptied.
        filtered={filteredStores.length}
        filters={filters}
        initialQuery={initialQuery as unknown as Record<string, unknown>}
        loading={loading}
        permissionModule="product"
        query={query as unknown as Record<string, unknown>}
        title={t("crud.store.name")}
        total={filteredStores.length}
        onAdd={() => {
          setEditingStore(null);
          setShowForm(true);
        }}
        onDelete={handleDelete}
        onEdit={handleEdit}
        onQueryChange={newQuery => setQuery(newQuery as unknown as StoreViewQuery)}
        onView={() => {
          // Viewing is handled by the DetailModal inside View
        }}
      />

      {/* Form Modal. Mounted only while it is open, which is what keeps the Area lookups from
          running on every visit to the list - see `StoreFormContainer`. */}
      {showForm && (
        <StoreFormContainer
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

      {/* Toast Notifications */}
      <ToastContainer toasts={toasts} onRemove={removeToast} />
    </>
  );
};

export default StoreView;
