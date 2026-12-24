// src/cms/components/case/formFields/ServiceCenterStorePreview.tsx
/**
 * Read-only preview of the active Store(s) mapped to the selected Service Center.
 *
 * Every hidden condition (no area, loading, empty/no match, failure/error) returns
 * null — there is deliberately no "not found" text, no empty block, and no error UI.
 */
import { useId } from "react";
import type { Area } from "@/cms/store/api/area";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  STORE_PREVIEW_FIELD_LABEL_KEYS,
  type StorePreviewField
} from "./serviceCenterStorePreview";
import { useServiceCenterStorePreview } from "./useServiceCenterStorePreview";

export interface ServiceCenterStorePreviewProps {
  area: Area | null | undefined;
  className?: string;
}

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

const ServiceCenterStorePreview = ({
  area,
  className = ""
}: ServiceCenterStorePreviewProps) => {
  const { t } = useTranslation();
  const headingId = useId();
  const { result } = useServiceCenterStorePreview(area);

  if (result.status === "hidden") {
    return null;
  }

  return (
    <section
      aria-labelledby={headingId}
      className={`col-span-2 mx-3 mb-4 rounded-lg border border-gray-200 bg-white p-3 dark:border-gray-700 dark:bg-white/[0.02] ${className}`.trim()}
    >
      <h4
        id={headingId}
        className="mb-3 text-xs font-medium uppercase tracking-wide text-gray-500 dark:text-gray-400"
      >
        {t("case.display.service_center_store_preview.title")}
      </h4>
      <div className="space-y-3">
        {result.cards.map(card => (
          <article
            key={card.id}
            className="rounded-lg border border-gray-100 p-3 dark:border-gray-800"
          >
            <h5 className="break-words text-sm font-semibold text-gray-900 dark:text-white">
              {card.name}
            </h5>
            <dl className="mt-3 grid grid-cols-1 gap-4 sm:grid-cols-3">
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
    </section>
  );
};

export default ServiceCenterStorePreview;
