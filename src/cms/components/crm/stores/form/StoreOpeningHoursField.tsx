// src/cms/components/crm/stores/form/StoreOpeningHoursField.tsx
/**
 * Opening hours: the two times and the "open 24 hours" flag as one control group.
 *
 * The three values are edited together because they are one statement, not three: a 24-hour store
 * has no opening times, so the times are disabled (and drawn muted) while the flag is on. The
 * payload builder drops `openTime`/`closeTime` entirely in that case - an empty string would read
 * back as a real, broken time - so leaving a stale value visible here would be misleading.
 */
import Checkbox from "@/core/components/form/input/Checkbox";
import Input from "@/core/components/form/input/InputField";
import Label from "@/core/components/form/Label";
import { useTranslation } from "@/core/hooks/useTranslation";

export interface StoreOpeningHoursPatch {
  openTime?: string;
  closeTime?: string;
  is24Hours?: boolean;
}

interface StoreOpeningHoursFieldProps {
  closeTime: string;
  /** `STORE_WRITE_MODE` still says "pending-backend": the whole group is a preview. */
  disabled?: boolean;
  is24Hours: boolean;
  openTime: string;
  onChange: (patch: StoreOpeningHoursPatch) => void;
}

const StoreOpeningHoursField = ({
  closeTime,
  disabled = false,
  is24Hours,
  openTime,
  onChange
}: StoreOpeningHoursFieldProps) => {
  const { t } = useTranslation();
  const timesDisabled = disabled || is24Hours;

  return (
    <div className="space-y-3">
      <div className="grid grid-cols-2 gap-4">
        <div>
          <Label htmlFor="store-form-openTime">{t("crud.store.form.openTime.label")}</Label>
          <Input
            id="store-form-openTime"
            name="openTime"
            type="time"
            value={openTime}
            disabled={timesDisabled}
            onChange={event => onChange({ openTime: event.target.value })}
          />
        </div>

        <div>
          <Label htmlFor="store-form-closeTime">{t("crud.store.form.closeTime.label")}</Label>
          <Input
            id="store-form-closeTime"
            name="closeTime"
            type="time"
            value={closeTime}
            disabled={timesDisabled}
            onChange={event => onChange({ closeTime: event.target.value })}
          />
        </div>
      </div>

      <Checkbox
        id="store-form-is24Hours"
        checked={is24Hours}
        disabled={disabled}
        label={t("crud.store.form.is24Hours.label")}
        onChange={checked => onChange({ is24Hours: checked })}
      />

      {is24Hours && (
        <p className="text-xs text-gray-500 dark:text-gray-400">
          {t("crud.store.form.is24Hours.hint")}
        </p>
      )}
    </div>
  );
};

export default StoreOpeningHoursField;
