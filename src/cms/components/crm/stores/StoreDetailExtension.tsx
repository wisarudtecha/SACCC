// src/cms/components/crm/stores/StoreDetailExtension.tsx
/**
 * The read-only half of the Store screen's detail modal.
 *
 * The CRM `View` renders a detail modal from the SAME columns as the table, so anything shown
 * there would also appear in the list - and the team asked for the list to stay exactly as it is.
 * So the store's attribute sections live here and reach the modal through `View`'s optional
 * `detailExtra` prop, BELOW the column grid: an extension, never a replacement.
 *
 * What it deliberately does not repeat: the columns already show the store name, the format, the
 * discount, the stock counts and the status, so those are absent here on purpose (a duplicate row
 * would read as two different fields that happen to agree).
 *
 * Every value comes straight off the record. A field the backend does not serve yet renders "-",
 * which is the truth: the CRM edit form collects it, but nothing has been persisted.
 */
import { useTranslation } from "@/core/hooks/useTranslation";
import type { Store } from "@/cms/types/store";
import { splitEmailList } from "@/cms/utils/storeEmailList";

/** The placeholder for a field the record does not carry. One character, so a row still aligns. */
const EMPTY = "-";

interface DetailRowProps {
  label: string;
  /** A list renders one entry per line (the Loop Email CC fields). */
  values?: string[];
  value?: string;
  /** `true` spans the full width - for addresses, remarks and the CC lists. */
  wide?: boolean;
}

const DetailRow = ({ label, value, values, wide = false }: DetailRowProps) => {
  const entries = values ?? (value === undefined || value.trim() === "" ? [] : [value]);

  return (
    <div className={wide ? "md:col-span-2" : undefined}>
      <dt className="text-sm text-gray-500 dark:text-gray-400">{label}</dt>

      <dd className="break-words font-semibold text-black dark:text-white">
        {entries.length === 0
          ? EMPTY
          : entries.map((entry, index) => (
            // The CC lists are the only multi-entry case, and their entries can repeat, so the
            // position is the only stable key available.
            <div key={`${entry}-${index}`}>{entry}</div>
          ))}
      </dd>
    </div>
  );
};

interface DetailSectionProps {
  title: string;
  children: React.ReactNode;
}

const DetailSection = ({ title, children }: DetailSectionProps) => (
  // The divider between sections is drawn by the wrapper (`&>section+section`), so adding or
  // reordering a section cannot leave a stray or missing line.
  <section>
    <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white/90">{title}</h3>

    <dl className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</dl>
  </section>
);

export interface StoreDetailExtensionProps {
  store: Store;
}

const StoreDetailExtension = ({ store }: StoreDetailExtensionProps) => {
  const { t } = useTranslation();

  // A 24-hour store has no times to show, and that is a statement about the store rather than an
  // empty field - so it replaces the two times instead of leaving them as two dashes.
  const openingHours = store.is24Hours === true
    ? t("crud.store.form.is24Hours.label")
    : [store.openTime, store.closeTime].filter(part => part !== undefined && part !== "").join(" - ");

  return (
    <div className="space-y-6 py-6 [&>section+section]:border-t [&>section+section]:border-gray-200 [&>section+section]:pt-6 dark:[&>section+section]:border-gray-700">
      <DetailSection title={t("crud.store.form.section.loopEmail")}>
        <DetailRow label={t("crud.store.form.storeEmail.label")} value={store.storeEmail} />
        <DetailRow
          label={t("crud.store.form.agmEmails.label")}
          values={splitEmailList(store.agmEmails)}
          wide
        />
        <DetailRow
          label={t("crud.store.form.gpmEmails.label")}
          values={splitEmailList(store.gpmEmails)}
          wide
        />
        <DetailRow
          label={t("crud.store.form.sfcEmails.label")}
          values={splitEmailList(store.sfcEmails)}
          wide
        />
        <DetailRow
          label={t("crud.store.form.operationHoEmails.label")}
          values={splitEmailList(store.operationHoEmails)}
          wide
        />
      </DetailSection>

      <DetailSection title={t("crud.store.form.section.location")}>
        {/* The Area labels are NOT fetched here: the district list reaches the whole Area tree
            (up to 20 000 rows) and ruling R20 keeps that behind the store form being open. The
            stored ids are shown as they are, and a store's own name IS its store-list name
            (decision D1), so the row above already says what this one points at. */}
        <DetailRow
          label={t("crud.store.form.district.label")}
          value={[store.countryId, store.provId, store.distId].filter(Boolean).join(" | ")}
        />
        <DetailRow label={t("crud.store.form.address.label")} value={store.address} wide />
      </DetailSection>

      <DetailSection title={t("crud.store.form.section.operation")}>
        <DetailRow label={t("crud.store.form.openingHours.label")} value={openingHours} />
        <DetailRow label={t("crud.store.form.goLiveDate.label")} value={store.goLiveDate} />
      </DetailSection>

      <DetailSection title={t("crud.store.form.section.contact")}>
        <DetailRow label={t("crud.store.form.storeManagerName.label")} value={store.storeManagerName} />
        <DetailRow label={t("crud.store.form.storeManagerTel.label")} value={store.storeManagerTel} />
        <DetailRow label={t("crud.store.form.storeTel.label")} value={store.storeTel} />
        <DetailRow label={t("crud.store.form.tel2.label")} value={store.tel2} />
        <DetailRow
          label={t("crud.store.form.latitude.label")}
          value={store.latitude === null || store.latitude === undefined ? undefined : String(store.latitude)}
        />
        <DetailRow
          label={t("crud.store.form.longitude.label")}
          value={store.longitude === null || store.longitude === undefined ? undefined : String(store.longitude)}
        />
        <DetailRow label={t("crud.store.form.remark.label")} value={store.remark} wide />
      </DetailSection>

      {/* Last on purpose: the team asked for the store format to sit at the bottom of the detail
          view instead of among the values the modal opens with, and the two codes belong with it -
          together they are the one block this feature added to the record's identity. */}
      <DetailSection title={t("crud.store.form.section.storeCodes")}>
        <DetailRow label={t("crud.store.form.storeCode.label")} value={store.storeCode} />
        <DetailRow label={t("crud.store.form.rmsCode.label")} value={store.rmsCode} />
        <DetailRow label={t("crud.store.form.storeFormat.label")} value={store.storeFormat} />
      </DetailSection>
    </div>
  );
};

export default StoreDetailExtension;
