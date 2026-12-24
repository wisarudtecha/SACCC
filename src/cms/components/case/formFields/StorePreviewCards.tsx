// src/cms/components/case/formFields/StorePreviewCards.tsx
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  STORE_PREVIEW_FIELD_LABEL_KEYS,
  type StorePreviewCard,
  type StorePreviewField
} from "./serviceCenterStorePreview";

interface PreviewFieldGroupProps {
  label: string;
  fields: StorePreviewField[];
}

const PreviewFieldGroup = ({ label, fields }: PreviewFieldGroupProps) => {
  const { t } = useTranslation();
  return (
    <div className="min-w-0">
      <dt className="text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400">
        {label}
      </dt>
      <dd className="mt-1 space-y-1 text-sm text-gray-900 dark:text-white">
        {fields.length === 0 ? (
          <span className="text-gray-400 dark:text-gray-500">-</span>
        ) : (
          fields.map(field => (
            <div key={field.key} className="break-words">
              <span className="block text-xs text-gray-500 dark:text-gray-400">
                {t(STORE_PREVIEW_FIELD_LABEL_KEYS[field.key])}
              </span>
              <span>{field.value}</span>
            </div>
          ))
        )}
      </dd>
    </div>
  );
};

export interface StorePreviewCardsProps {
  cards: StorePreviewCard[];
  /** Single-column compact layout for the hover tooltip. */
  compact?: boolean;
}

const StorePreviewCards = ({ cards, compact = false }: StorePreviewCardsProps) => {
  const { t } = useTranslation();
  return (
    <div className="space-y-3">
      {cards.map(card => (
        <article
          key={card.id}
          className="rounded-lg border border-gray-100 p-3 dark:border-gray-800"
        >
          <h5 className="break-words text-sm font-semibold text-gray-900 dark:text-white">
            {card.name}
          </h5>
          <dl
            className={`mt-3 grid ${
              compact ? "grid-cols-1 gap-2" : "grid-cols-1 gap-4 sm:grid-cols-3"
            }`}
          >
            <PreviewFieldGroup
              label={t("case.display.service_center_store_preview.phone_number")}
              fields={card.phoneNumbers}
            />
            <PreviewFieldGroup
              label={t("case.display.service_center_store_preview.sfc")}
              fields={card.sfc}
            />
            <PreviewFieldGroup
              label={t("case.display.service_center_store_preview.agm")}
              fields={card.agm}
            />
          </dl>
        </article>
      ))}
    </div>
  );
};

export default StorePreviewCards;
