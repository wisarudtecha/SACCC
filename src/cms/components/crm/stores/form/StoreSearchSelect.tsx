// src/cms/components/crm/stores/form/StoreSearchSelect.tsx
/**
 * A single-choice picker the admin can type into.
 *
 * The Store form's three Location levels and the two parents in the "add a missing Area record"
 * dialog are all long lists (a country, up to a hundred provinces, thousands of districts), and the
 * team's requirement is that EVERY level is searchable. The shared native `Select` is not, so these
 * five controls use `CustomizableSelect` - the same searchable control the district picker already
 * uses - and this wrapper exists so the single-select conversion is written once instead of five
 * times.
 *
 * The `options` array MUST be memoised by the caller: `CustomizableSelect` writes state from an
 * effect keyed on its `options` prop, so a fresh array every render is a render loop, not merely
 * wasted work. That is why this component deliberately does not build the array itself.
 */
import CustomizableSelect from "@/core/components/form/CustomizableSelect";

export interface StoreSearchSelectOption {
  value: string;
  label: string;
}

interface StoreSearchSelectProps {
  disabled?: boolean;
  options: StoreSearchSelectOption[];
  /** `""` renders the control's own empty state. */
  value: string;
  onChange: (value: string) => void;
}

const StoreSearchSelect = ({ disabled = false, options, value, onChange }: StoreSearchSelectProps) => (
  <CustomizableSelect
    multiple={false}
    disabled={disabled}
    options={options}
    value={value}
    onChange={next => onChange(typeof next === "string" ? next : next[0] ?? "")}
  />
);

export default StoreSearchSelect;
