import type React from "react";
import type { FC } from "react";

interface InputProps {
  type?: "text" | "number" | "email" | "password" | "date" | "time" | string;
  id?: string;
  name?: string;
  placeholder?: string;
  value?: string | number;
  onChange?: (e: React.ChangeEvent<HTMLInputElement>) => void;
  onKeyDown?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  /**
   * Fires after the key is released, so `selectionStart` reflects the NEW caret
   * position (unlike `onKeyDown`). Used by fields that insert at the cursor.
   */
  onKeyUp?: (e: React.KeyboardEvent<HTMLInputElement>) => void;
  className?: string;
  min?: string;
  max?: string;
  minlength?: number;
  minLength?: number;
  maxlength?: number;
  maxLength?: number;
  step?: number;
  disabled?: boolean;
  success?: boolean;
  error?: boolean;
  hint?: string;
  ref?: React.Ref<HTMLInputElement>;
  onBlur?: (e: React.FocusEvent<HTMLInputElement>) => void;
  onFocus?: (e: React.FocusEvent<HTMLInputElement>) => void;
  title?: string; 
  onClick?: () => void;
  checked?: boolean;
  required?: boolean;
  readOnly?: boolean;
  lang?:string
  pattern?: string;
  autoComplete?: string;
  onPaste?: (e: React.ClipboardEvent<HTMLInputElement>) => void;
  wrapperClassName?:string
  /**
   * Ids of the elements that describe this input (hint / help text), so assistive
   * tech announces them. Optional and additive - existing callers are unaffected.
   */
  "aria-describedby"?: string;
}

const Input: FC<InputProps> = ({
  type = "text",
  id,
  name,
  placeholder,
  value,
  onChange,
  onKeyDown,
  onKeyUp,
  className = "",
  min,
  max,
  step,
  disabled = false,
  success = false,
  error = false,
  hint,
  ref,
  onBlur,
  onFocus,
  title = "",
  onClick = () => {},
  checked = false, 
  required = false,
  readOnly= false,
  lang,
  minlength,
  minLength,
  maxlength,
  maxLength,
  pattern,
  autoComplete,
  onPaste,
  wrapperClassName,
  "aria-describedby": ariaDescribedBy
}) => {
  // datetime-local only shows its native picker when clicking the calendar icon -
  // showPicker() lets a click anywhere in the input open it too.
  const handleClick = (e: React.MouseEvent<HTMLInputElement>) => {
    if (type === "datetime-local" && !disabled && !readOnly) {
      e.currentTarget.showPicker?.();
    }
    onClick();
  };

  let inputClasses = ` h-11 w-full rounded-lg border appearance-none px-4 py-2.5 text-sm shadow-theme-xs placeholder:text-gray-400 focus:outline-hidden focus:ring-3  dark:bg-gray-900 dark:text-white/90 dark:placeholder:text-white/30 ${className}`;

  if (disabled) {
    inputClasses += ` text-gray-500 border-gray-300 opacity-40 bg-gray-100 cursor-not-allowed dark:bg-gray-800 dark:text-gray-400 dark:border-gray-700 opacity-40`;
  } else if (error) {
    inputClasses += `  border-error-500 focus:border-error-300 focus:ring-error-500/20 dark:text-error-400 dark:border-error-500 dark:focus:border-error-800`;
  } else if (success) {
    inputClasses += `  border-success-500 focus:border-success-300 focus:ring-success-500/20 dark:text-success-400 dark:border-success-500 dark:focus:border-success-800`;
  } else {
    inputClasses += ` bg-transparent text-gray-800 border-gray-300 focus:border-brand-300 focus:ring-brand-500/20 dark:border-gray-700 dark:text-white/90  dark:focus:border-brand-800`;
  }

  return (
    <div className={`relative ${wrapperClassName}`}>
      <input
        ref={ref}
        type={type}
        id={id}
        name={name}
        placeholder={placeholder}
        value={value}
        onChange={onChange}
        onKeyDown={onKeyDown}
        onKeyUp={onKeyUp}
        min={min}
        max={max}
        step={step}
        disabled={disabled}
        className={inputClasses}
        onBlur={onBlur}
        onFocus={onFocus}
        title={title}
        onClick={handleClick}
        checked={checked}
        required={required}
        readOnly={readOnly}
        lang={lang}
        minLength={minlength || minLength}
        maxLength={maxlength || maxLength}
        pattern={pattern}
        autoComplete={autoComplete}
        onPaste={onPaste}
        aria-describedby={ariaDescribedBy}
      />

      {hint && (
        <p
          className={`mt-1.5 text-xs ${
            error
              ? "text-error-500"
              : success
              ? "text-success-500"
              : "text-gray-500"
          }`}
        >
          {hint}
        </p>
      )}
    </div>
  );
};

export default Input;
