// src/cms/components/crm/stores/StoreDetailParts.tsx
/**
 * The two pieces of markup every read-only Store detail block is built from.
 *
 * They were private to `StoreDetailExtension` while the detail modal had ONE extension. It has
 * since gained a Loop Email tab, so the same row/section shapes are rendered in two files - and two
 * copies of a `dt`/`dd` structure is how one of them quietly drifts from the other. They live here
 * once, and both surfaces import them.
 *
 * Nothing here reads state or data: a block passes a label and already-formatted values.
 */
import type { ReactNode } from "react";

/** The placeholder for a field the record does not carry. One character, so a row still aligns. */
export const EMPTY_VALUE = "-";

interface StoreDetailRowProps {
  label: string;
  /** A list renders one entry per line (the Loop Email CC fields). */
  values?: string[];
  value?: string;
  /** `true` spans the full width - for addresses, remarks and the CC lists. */
  wide?: boolean;
}

export const StoreDetailRow = ({ label, value, values, wide = false }: StoreDetailRowProps) => {
  const entries = values ?? (value === undefined || value.trim() === "" ? [] : [value]);

  return (
    <div className={wide ? "md:col-span-2" : undefined}>
      <dt className="text-sm text-gray-500 dark:text-gray-400">{label}</dt>

      <dd className="break-words font-semibold text-black dark:text-white">
        {entries.length === 0
          ? EMPTY_VALUE
          : entries.map((entry, index) => (
            // The CC lists are the only multi-entry case, and their entries can repeat, so the
            // position is the only stable key available.
            <div key={`${entry}-${index}`}>{entry}</div>
          ))}
      </dd>
    </div>
  );
};

interface StoreDetailSectionProps {
  title: string;
  children: ReactNode;
}

export const StoreDetailSection = ({ title, children }: StoreDetailSectionProps) => (
  // The divider between sections is drawn by the wrapper (`&>section+section`), so adding or
  // reordering a section cannot leave a stray or missing line.
  <section>
    <h3 className="mb-3 text-sm font-semibold text-gray-800 dark:text-white/90">{title}</h3>

    <dl className="grid grid-cols-1 gap-4 md:grid-cols-2">{children}</dl>
  </section>
);

export default StoreDetailSection;
