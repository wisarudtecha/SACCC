// src/cms/components/crm/stores/StoreDetailExtension.tsx
/**
 * The read-only half of the Store screen's detail modal: the ATTRIBUTE sections.
 *
 * The CRM `View` renders a detail modal from the SAME columns as the table, so anything shown
 * there would also appear in the list - and the team asked for the list to stay as it is. So the
 * store's attribute sections live here and reach the modal through `View`'s optional
 * `detailExtra` prop, as its own tab.
 *
 * The Loop Email block is NOT here any more: it is a mail-routing concern rather than a store
 * attribute, and the team asked for it to have a tab of its own - see
 * `StoreLoopEmailExtension`, which the store screen passes through `detailExtraTabs`.
 *
 * What it deliberately does not repeat: the columns already show the store name, the discount, the
 * stock counts and the status, so those are absent here on purpose (a duplicate row would read as
 * two different fields that happen to agree).
 *
 * Every value comes straight off the record. A field the backend does not serve yet renders "-",
 * which is the truth: the CRM edit form collects it, but nothing has been persisted.
 */
import { useTranslation } from "@/core/hooks/useTranslation";
import type { Store } from "@/cms/types/store";
import { StoreDetailRow, StoreDetailSection } from "./StoreDetailParts";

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
      {/* Ruling: Store Codes & Format -> Location -> Contact -> Operation. The store format sits
          with the two codes, which is the one block this feature added to the record's identity. */}
      <StoreDetailSection title={t("crud.store.form.section.storeCodes")}>
        <StoreDetailRow label={t("crud.store.form.storeCode.label")} value={store.storeCode} />
        <StoreDetailRow label={t("crud.store.form.rmsCode.label")} value={store.rmsCode} />
        <StoreDetailRow label={t("crud.store.form.storeFormat.label")} value={store.storeFormat} />
        <StoreDetailRow label={t("crud.store.form.locationCode.label")} value={store.locationCode} />
      </StoreDetailSection>

      <StoreDetailSection title={t("crud.store.form.section.location")}>
        {/* The Area labels are NOT fetched here: the district list reaches the whole Area tree
            (up to 20 000 rows) and ruling R20 keeps that behind the store form being open. The
            stored ids are shown as they are, and a store's own name IS its store-list name
            (decision D1), so the row above already says what this one points at. The label speaks
            in levels, the same word the form uses. */}
        <StoreDetailRow
          label={t("crud.store.form.location.level3")}
          value={[store.countryId, store.provId, store.distId].filter(Boolean).join(" | ")}
        />
        <StoreDetailRow label={t("crud.store.form.address.label")} value={store.address} wide />
      </StoreDetailSection>

      <StoreDetailSection title={t("crud.store.form.section.contact")}>
        <StoreDetailRow label={t("crud.store.form.storeManagerName.label")} value={store.storeManagerName} />
        <StoreDetailRow label={t("crud.store.form.storeManagerTel.label")} value={store.storeManagerTel} />
        <StoreDetailRow label={t("crud.store.form.storeTel.label")} value={store.storeTel} />
        <StoreDetailRow label={t("crud.store.form.tel2.label")} value={store.tel2} />
        <StoreDetailRow
          label={t("crud.store.form.latitude.label")}
          value={store.latitude === null || store.latitude === undefined ? undefined : String(store.latitude)}
        />
        <StoreDetailRow
          label={t("crud.store.form.longitude.label")}
          value={store.longitude === null || store.longitude === undefined ? undefined : String(store.longitude)}
        />
        <StoreDetailRow label={t("crud.store.form.remark.label")} value={store.remark} wide />
      </StoreDetailSection>

      <StoreDetailSection title={t("crud.store.form.section.operation")}>
        <StoreDetailRow label={t("crud.store.form.openingHours.label")} value={openingHours} />
        <StoreDetailRow label={t("crud.store.form.goLiveDate.label")} value={store.goLiveDate} />
      </StoreDetailSection>
    </div>
  );
};

export default StoreDetailExtension;
