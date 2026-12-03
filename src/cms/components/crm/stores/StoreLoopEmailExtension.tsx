// src/cms/components/crm/stores/StoreLoopEmailExtension.tsx
/**
 * The read-only Loop Email block of the Store detail modal - its own tab.
 *
 * The team's ruling: Loop Email is a mail-routing concern (one TO mailbox and four CC lists), not
 * an attribute of the store, so it is not one of the sections the Additional Info tab scrolls
 * through. The form has a tab for it too, and this is the same split on the read-only side, reached
 * through `View`'s `detailExtraTabs`.
 *
 * The CC halves are stored the way the customer's own file writes them: several addresses in one
 * `;`-separated string. They are split for display, one address per line, so a five-address list is
 * readable instead of one long wrapped line.
 */
import { useTranslation } from "@/core/hooks/useTranslation";
import type { Store } from "@/cms/types/store";
import { splitEmailList } from "@/cms/utils/storeEmailList";
import { StoreDetailRow, StoreDetailSection } from "./StoreDetailParts";

export interface StoreLoopEmailExtensionProps {
  store: Store;
}

const StoreLoopEmailExtension = ({ store }: StoreLoopEmailExtensionProps) => {
  const { t } = useTranslation();

  return (
    <div className="space-y-6 py-6">
      <StoreDetailSection title={t("crud.store.form.section.loopEmail")}>
        <StoreDetailRow label={t("crud.store.form.storeEmail.label")} value={store.storeEmail} />
        <StoreDetailRow
          label={t("crud.store.form.agmEmails.label")}
          values={splitEmailList(store.agmEmails)}
          wide
        />
        <StoreDetailRow
          label={t("crud.store.form.gpmEmails.label")}
          values={splitEmailList(store.gpmEmails)}
          wide
        />
        <StoreDetailRow
          label={t("crud.store.form.sfcEmails.label")}
          values={splitEmailList(store.sfcEmails)}
          wide
        />
        <StoreDetailRow
          label={t("crud.store.form.operationHoEmails.label")}
          values={splitEmailList(store.operationHoEmails)}
          wide
        />
      </StoreDetailSection>
    </div>
  );
};

export default StoreLoopEmailExtension;
