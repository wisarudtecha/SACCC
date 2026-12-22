// /src/components/form/CustomizableSelect.tsx
//
// A single/multi choice picker the user can TYPE into.
//
// Shared control: the Store form's Location levels, the district picker and the Case
// Escalation configuration screen all use it, so changes here reach all of them.
//
// KEYBOARD + ARIA (added 2026-12-14): the options used to be plain `<div onClick>`
// elements with no roles and no keyboard path - usable with a mouse only. The control
// now exposes the combobox pattern: the trigger is focusable and announces itself,
// ArrowDown/Up move through the options, Enter chooses, Escape closes, and each option
// carries `role="option"` + `aria-selected`. The search box is the element that holds
// focus while the list is open, which is where the arrow keys are handled.
//
// `placeholder` is now used as given. It was previously read as
// `t("common.search_placeholder") || placeholder`, and since `t` returns the key when it
// resolves (and that key DOES resolve) the caller's placeholder could never appear.
import { useEffect, useId, useLayoutEffect, useRef, useState } from "react";
import { useTranslation } from "@/core/hooks/useTranslation";
import Input from "@/core/components/form/input/InputField";
import { CloseIcon } from "@/core/icons";
import RichTextPreview from "@/core/components/rich-text/RichTextPreview";
import {
  computePanelPlacement,
  type PanelPlacement
} from "@/core/utils/floatingPanel";

export interface CustomSelectOption {
  value: string;
  label: string;
  /**
   * HTML body for live preview (e.g. a MessageTemplate's `body`). An absent or blank
   * body disables preview for that option; tokens render through `RichTextPreview`.
   */
  body?: string;
}

type Option = CustomSelectOption;

/** Default token substitution for previews when the caller supplies no resolver. */
const defaultResolvePreviewToken = (key: string): string => `[${key}]`;

/** Hover tooltip metrics: deliberately large, still bounded to the viewport. */
const HOVER_PREVIEW_METRICS = {
  maxWidth: 420,
  maxHeight: 360,
  minHeight: 160,
  gap: 8,
  viewportMargin: 12
};

interface HoveredPreview {
  option: Option;
  rect: { top: number; bottom: number; left: number; right: number };
}

interface CustomSelectProps {
  className?: string;
  disabled?: boolean;
  // key?: string;
  multiple?: boolean;
  /**
   * Where the open list is drawn.
   *
   *   "absolute" (default) - inside the field's own box. Right on a page.
   *   "inline"             - in the flow, pushing content down (the old `onModal`).
   *   "fixed"              - an OVERLAY measured against the viewport.
   *
   * "fixed" is the one to use inside a scrolling dialog: an `absolute` list is clipped by
   * the dialog's scroll box, and an `inline` list RESIZES the dialog while it is open.
   * Supersedes `onModal`, which is still honoured for existing callers.
   */
  placement?: "absolute" | "inline" | "fixed";
  onModal?: boolean;
  options?: Option[];
  placeholder?: string;
  value?: string[] | string; // support multi-select
  asyncFetch?: (query: string, page: number) => Promise<Option[]>;
  onCallback?: (value: boolean) => void;
  onChange: (value: string[] | string) => void;
  /** Element id of the trigger, so a `<label htmlFor>` can point at this control. */
  id?: string;
  /** Id of the element that names this control (alternative to `id` + `<label>`). */
  ariaLabelledBy?: string;
  /** Marks the control when a validator has reported it. */
  hasError?: boolean;
  /**
   * Resolves a `{{key}}` inside a preview body. Callers with translated placeholder
   * labels pass `createPreviewTokenResolver`; without one a neutral `[key]` is shown.
   */
  resolvePreviewToken?: (key: string) => string;
  /**
   * Suppresses the selected-option preview below the trigger while leaving the hover
   * tooltip working. A caller that renders its own richer preview (the escalation
   * template preview) uses this so only one preview appears.
   */
  hideSelectedPreview?: boolean;
}

const CustomizableSelect: React.FC<CustomSelectProps> = ({
  className = "",
  disabled = false,
  // key = new Date().getTime().toString(),
  multiple = true,
  placement,
  onModal = false,
  options = [],
  placeholder,
  value = [],
  asyncFetch,
  onCallback,
  onChange,
  id,
  ariaLabelledBy,
  hasError = false,
  resolvePreviewToken,
  hideSelectedPreview = false
}) => {
  const { t } = useTranslation();
  const [inputValue, setInputValue] = useState("");
  const [fetchedOptions, setFetchedOptions] = useState<Option[]>(options);
  const [isOpen, setIsOpen] = useState(false);
  const [page, setPage] = useState(1);
  const [hasMore, setHasMore] = useState(true);
  const [isLoading, setIsLoading] = useState(false);
  /** Which option keyboard navigation is on; -1 = none. */
  const [activeIndex, setActiveIndex] = useState(-1);
  const [hoveredPreview, setHoveredPreview] = useState<HoveredPreview | null>(null);
  const [showSelectedPreview, setShowSelectedPreview] = useState(true);
  const previewRegionId = useId();
  const resolveToken = resolvePreviewToken ?? defaultResolvePreviewToken;

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLDivElement>(null);
  const searchInputRef = useRef<HTMLInputElement>(null);

  /**
   * The resolved drawing mode.
   *
   * `onModal` is the older spelling of `placement="inline"`; callers that still pass it
   * keep working, and `placement` wins when both are given.
   */
  const placementMode: "absolute" | "inline" | "fixed" =
    placement ?? (onModal ? "inline" : "absolute");

  /** Viewport-anchored position of the open list, measured in `placement="fixed"`. */
  const [fixedPlacement, setFixedPlacement] = useState<PanelPlacement | null>(null);

  const pageSize = 10;

  // Default only when the caller gives none: "Search..." is what this control said
  // before, so an existing caller that passes nothing keeps its wording.
  const resolvedPlaceholder = placeholder ?? t("common.search_placeholder");

  const listboxId = id ? `${id}-listbox` : undefined;
  const optionId = (index: number): string | undefined =>
    id ? `${id}-option-${index}` : undefined;

  useEffect(() => {
    if (!asyncFetch) {
      // Client-side filtering logic
      const filtered = options.filter(opt =>
        opt.label?.toLowerCase().includes(inputValue.toLowerCase())
      );

      // const pageSize = 20;
      const start = (page - 1) * pageSize;
      const end = page * pageSize;

      const nextChunk = filtered.slice(start, end);

      setHasMore(end < filtered.length);

      setFetchedOptions(prev => {
        if (page === 1) {
          return nextChunk;
        }

        const map = new Map(
          [...prev, ...nextChunk].map(item => [item.value, item])
        );

        return Array.from(map.values());

        // page === 1 ? filtered.slice(start, end) : [...prev, ...filtered.slice(start, end)]
    });

      return;
    }

    if (inputValue.length < 3) {
      setFetchedOptions([]); // Clear options if not enough characters
      setHasMore(false);
      return;
    }

    const delayDebounce = setTimeout(async () => {
      setIsLoading(true);

      const newOptions = await asyncFetch(inputValue, page);

      setFetchedOptions(prev => {
        if (page === 1) {
          return newOptions;
        }

        const map = new Map(
          [...prev, ...newOptions].map(item => [item.value, item])
        );

        return Array.from(map.values());
      });

      setHasMore(newOptions.length > 0);
      setIsLoading(false);
    }, 300);

    return () => clearTimeout(delayDebounce);
  // // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [inputValue, page, asyncFetch, options]);

  // A stale highlight would choose an option the user can no longer see.
  useEffect(() => {
    setActiveIndex(-1);
  }, [inputValue, isOpen]);

  // The tooltip belongs to the open list; closing it must not leave one floating.
  useEffect(() => {
    if (!isOpen) {
      setHoveredPreview(previous => (previous === null ? previous : null));
    }
  }, [isOpen]);

  const selectedValues = Array.isArray(value) ? value : [value];
  let selectedPreviewOption: Option | null = null;
  for (const selectedValue of selectedValues) {
    const option = options.find(
      candidate => candidate.value === selectedValue && (candidate.body ?? "").trim() !== ""
    );
    if (option) {
      selectedPreviewOption = option;
      break;
    }
  }
  const selectedPreviewValue = selectedPreviewOption?.value ?? "";

  // A new selection starts with its preview visible again.
  useEffect(() => {
    if (selectedPreviewValue) {
      setShowSelectedPreview(true);
    }
  }, [selectedPreviewValue]);

  const hoverPlacement = hoveredPreview
    ? computePanelPlacement(
        hoveredPreview.rect,
        { width: window.innerWidth, height: window.innerHeight },
        "start",
        HOVER_PREVIEW_METRICS
      )
    : null;

  const handleOptionMouseEnter = (option: Option, event: React.MouseEvent<HTMLDivElement>) => {
    if ((option.body ?? "").trim() === "") {
      setHoveredPreview(previous => (previous === null ? previous : null));
      return;
    }
    const rect = event.currentTarget.getBoundingClientRect();
    setHoveredPreview({
      option,
      rect: { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right }
    });
  };

  const clearHoverPreview = (value: string) => {
    setHoveredPreview(previous =>
      previous && previous.option.value === value ? null : previous
    );
  };

  const toggleOption = (val: string) => {
    if (!multiple) {
      const updated = val;

      onChange(updated);
      setIsOpen(false);
      setInputValue("");

      return;
    }

    const updated = Array.isArray(value) && value.includes(val)
      ? value.filter(v => v !== val)
      : [...value, val];

    onChange(updated);
  };

  const handleScroll = (e: React.UIEvent<HTMLDivElement>) => {
    const { scrollTop, scrollHeight, clientHeight } = e.currentTarget;

    // The tooltip is viewport-anchored to the option it came from; once the list
    // scrolls that anchor is no longer where the option is.
    setHoveredPreview(previous => (previous === null ? previous : null));

    if (scrollTop + clientHeight >= scrollHeight - 5
      && hasMore && !isLoading
    ) {
      setPage(prev => prev + 1);
    }
  };

  const handleClickOutside = (e: MouseEvent) => {
    // setInputValue("");

    if (containerRef.current && !containerRef.current.contains(e.target as Node)) {
      setInputValue("");
      setPage(1);
      setIsOpen(false);
    }
  };

  useEffect(() => {
    document.addEventListener("mousedown", handleClickOutside);

    return () => document.removeEventListener("mousedown", handleClickOutside);
  }, []);

  // Focus the search input as soon as the list opens.
  //
  // `preventScroll` matters: `focus()` scrolls the nearest scrollable ancestor to reveal
  // the target, and here that ancestor is the list itself - it scrolled 21px on open,
  // putting the search box 20px ABOVE the list's top edge (measured in a real browser),
  // so the first thing a user saw was a clipped search field.
  useEffect(() => {
    if (isOpen) {
      searchInputRef.current?.focus({ preventScroll: true });
    }
  }, [isOpen]);

  /**
   * Measure where the overlay list goes.
   *
   * `position: fixed` uses VIEWPORT coordinates, so the trigger is measured rather than
   * trusted: the dialog it sits in may have scrolled, and a list drawn at coordinates
   * captured at mount would hover in the wrong place. Scroll is captured (not bubbled)
   * because the scrolling element here is the dialog body, not the window.
   */
  useLayoutEffect(() => {
    if (!isOpen || placementMode !== "fixed") {
      setFixedPlacement(null);
      return;
    }

    const update = () => {
      const trigger = triggerRef.current;
      if (!trigger) {
        return;
      }
      const rect = trigger.getBoundingClientRect();
      setFixedPlacement(
        computePanelPlacement(
          { top: rect.top, bottom: rect.bottom, left: rect.left, right: rect.right },
          { width: window.innerWidth, height: window.innerHeight },
          "start",
          {
            // At least as wide as the field, so the list does not look detached from it.
            maxWidth: Math.max(rect.width, 240),
            maxHeight: 240,
            minHeight: 120,
            gap: 4,
            viewportMargin: 8
          }
        )
      );
    };

    update();
    window.addEventListener("resize", update);
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [isOpen, placementMode]);

  const getOptionLabel = (val: string): string => {
    // First try to find in original options
    const optionLabel = options.find(opt => opt.value === val)?.label;

    if (optionLabel) {
      return optionLabel;
    }

    // Fallback to fetchedOptions (for async loaded items)
    const fetchedLabel = fetchedOptions.find(opt => opt.value === val)?.label;

    // Last resort: the raw value, so a stored choice that is not in the list still
    // reads as something instead of rendering blank.
    return fetchedLabel || val;
  };

  const handleOpen = () => {
    if (disabled) {
      return;
    }

    setPage(1);
    setHasMore(true);
    setActiveIndex(-1);
    setIsOpen(prev => !prev);
  };

  const closeList = () => {
    setInputValue("");
    setPage(1);
    setIsOpen(false);
  };

  /** Keys on the trigger: open it without a mouse. */
  const handleTriggerKeyDown = (event: React.KeyboardEvent<HTMLDivElement>) => {
    if (disabled) {
      return;
    }
    if (event.key === "ArrowDown" || event.key === "Enter" || event.key === " ") {
      event.preventDefault();
      if (!isOpen) {
        handleOpen();
      }
    }
    if (event.key === "Escape" && isOpen) {
      event.preventDefault();
      closeList();
    }
  };

  /** Keys inside the open list: move, choose, dismiss. */
  const handleSearchKeyDown = (event: React.KeyboardEvent<HTMLInputElement>) => {
    if (event.key === "Escape") {
      event.preventDefault();
      closeList();
      return;
    }

    if (event.key === "ArrowDown") {
      event.preventDefault();
      setActiveIndex(previous =>
        fetchedOptions.length === 0
          ? -1
          : Math.min(previous + 1, fetchedOptions.length - 1)
      );
      return;
    }

    if (event.key === "ArrowUp") {
      event.preventDefault();
      setActiveIndex(previous => Math.max(previous - 1, 0));
      return;
    }

    if (event.key === "Enter") {
      const active = fetchedOptions[activeIndex];
      if (active) {
        // Only intercept Enter when an option is highlighted: otherwise the key is
        // the user's business and the surrounding form must not be submitted by this
        // control's doing.
        event.preventDefault();
        toggleOption(active.value);
      }
    }
  };

  const hasValue = Array.isArray(value) ? value.length > 0 : Boolean(value);

  const handleClear = (e: React.MouseEvent) => {
    e.stopPropagation();

    onChange(multiple ? [] : "");
    setInputValue("");
  };

  const errorClasses = hasError
    ? "border-error-500 dark:border-error-500"
    : "border-gray-300 dark:border-gray-700";

  return (
    <div ref={containerRef} className={`relative ${className}`}>
      {/* The trigger and its clear button share this wrapper so the x is positioned against the
          FIELD. The selected preview is a sibling below; pinning the button to the outer container
          made it land halfway down the preview whenever the preview was visible. */}
      <div className="relative">
      <div
        id={id}
        role="combobox"
        aria-haspopup="listbox"
        aria-expanded={isOpen}
        aria-controls={isOpen ? listboxId : undefined}
        aria-labelledby={ariaLabelledBy}
        aria-disabled={disabled || undefined}
        tabIndex={disabled ? -1 : 0}
        onKeyDown={handleTriggerKeyDown}
        ref={triggerRef}
        className={`
          min-h-11 w-full appearance-none rounded-lg border px-4 py-2.5 pr-11 text-sm shadow-theme-xs focus:outline-hidden focus:ring-3 cursor-pointer 
          ${errorClasses} bg-transparent placeholder:text-gray-400 focus:border-brand-300 focus:ring-brand-500/10 text-gray-400 
          dark:bg-gray-900 dark:placeholder:text-white/30 dark:focus:border-brand-800 dark:text-gray-400 
          ${disabled && "opacity-50" || ""}
        `}
        onClick={handleOpen}
        // onClick={() => !disabled && setIsOpen(prev => !prev)}
      >
        {value && value.length > 0 ? (
          <div className="flex flex-wrap gap-1">
            {Array.isArray(value) && value.map(val => {
              // const label = fetchedOptions.find(opt => opt.value === val)?.label || val;
              const label = getOptionLabel(val);

              return (
                <span
                  key={val}
                  // className="bg-blue-100 dark:bg-blue-800 text-blue-700 dark:text-blue-200 px-2 py-0.5 rounded text-xs"
                  className={`${multiple
                    && "bg-blue-100 dark:bg-blue-800 text-blue-700 dark:text-blue-200 px-2 py-0.5 rounded text-xs"
                    || "text-gray-800 dark:text-white/90"
                  }`}
                >
                  {label}
                </span>
              );
            }) || <span className="text-gray-800 dark:text-white/90">{getOptionLabel(value as string)}</span>}
          </div>
        ) : (
          <span className="text-gray-400 dark:text-gray-500">{resolvedPlaceholder}</span>
        )}
      </div>

      {hasValue && !disabled && (
        <button
          type="button"
          onClick={handleClear}
          aria-label="Clear selection"
          className="absolute right-3 top-1/2 -translate-y-1/2 text-gray-400 hover:text-gray-600 dark:hover:text-gray-200"
        >
          <CloseIcon className="w-4 h-4" />
        </button>
      )}
      </div>

      {isOpen && (
        <div
          id={listboxId}
          role="listbox"
          aria-multiselectable={multiple || undefined}
          onScroll={handleScroll}
          // In "fixed" mode the list is an OVERLAY at measured viewport coordinates, so it
          // neither grows the dialog that contains it nor gets clipped by that dialog's
          // scroll box. Rendering waits for the measurement so nothing flashes at the
          // wrong place for a frame.
          style={
            placementMode === "fixed" && fixedPlacement
              ? {
                  position: "fixed",
                  top: fixedPlacement.top,
                  bottom: fixedPlacement.bottom,
                  left: fixedPlacement.left,
                  width: fixedPlacement.width,
                  maxHeight: fixedPlacement.maxHeight,
                  zIndex: 100000
                }
              : undefined
          }
          className={`
            ${placementMode === "absolute" ? "absolute max-h-60" : ""}
            ${placementMode === "fixed" ? (fixedPlacement ? "" : "sr-only") : ""}
            z-99999 mt-1 w-full overflow-y-auto rounded border bg-white dark:bg-gray-900 shadow-lg
          `}
        >
          <div className="sticky top-0 z-10 bg-white dark:bg-gray-900">
            <Input
              ref={searchInputRef}
              type="text"
              value={inputValue}
              onChange={e => {
                setPage(1);
                setInputValue(e.target.value);
              }}
              onKeyDown={handleSearchKeyDown}
              aria-activedescendant={
                activeIndex >= 0 ? optionId(activeIndex) : undefined
              }
              className="rounded-none border-0 border-b-2"
              placeholder={resolvedPlaceholder}
            />
          </div>
          {fetchedOptions?.length && (fetchedOptions.map((opt, index) => (
            <div
              key={opt.value}
              id={optionId(index)}
              role="option"
              aria-selected={
                Array.isArray(value) ? value.includes(opt.value) : value === opt.value
              }
              onClick={() => toggleOption(opt.value)}
              onMouseEnter={event => handleOptionMouseEnter(opt, event)}
              onMouseLeave={() => clearHoverPreview(opt.value)}
              className={`
                px-3 py-2 cursor-pointer hover:bg-gray-200 dark:hover:bg-gray-700 text-gray-900 dark:text-white
                ${index === activeIndex ? "bg-gray-200 dark:bg-gray-700" : ""}
                ${Array.isArray(value) && value.includes(opt.value)
                  ? "bg-blue-100 dark:bg-blue-800 text-gray-900 dark:text-white"
                  : value === opt.value
                    ? "bg-blue-100 dark:bg-blue-800 text-gray-900 dark:text-white"
                    : ""
                }
              `}
            >
              {opt.label}
            </div>
          ))) || (onCallback && (
            <span className="block px-3 py-2 text-gray-500 dark:text-gray-400 text-sm">
              No options found,
              <a className="text-blue-500 dark:text-blue-400 hover:underline cursor-pointer ml-1"
                onClick={value => onCallback?.(value as unknown as boolean)}
              >
                Click here to add new.
              </a>
            </span>
          ))}
        </div>
      )}

      {!hideSelectedPreview && selectedPreviewOption && (
        <div className="mt-2 overflow-hidden rounded-lg border border-gray-200 bg-white shadow-theme-xs dark:border-gray-700 dark:bg-gray-900">
          <div className="flex items-center justify-between gap-2 px-3 py-2">
            <span className="text-xs font-medium text-gray-600 dark:text-gray-300">
              {t("common.preview")}
            </span>
            <button
              type="button"
              aria-expanded={showSelectedPreview}
              aria-controls={previewRegionId}
              onClick={() => setShowSelectedPreview(previous => !previous)}
              className="rounded-md px-2 py-1 text-xs font-medium text-gray-600 transition hover:bg-gray-100 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-300 dark:hover:bg-white/[0.06]"
            >
              {showSelectedPreview
                ? t("common.hide_preview")
                : t("common.show_preview")}
            </button>
          </div>

          {showSelectedPreview && (
            <div
              id={previewRegionId}
              className="max-h-60 overflow-y-auto border-t border-gray-100 dark:border-gray-800"
            >
              <RichTextPreview
                html={selectedPreviewOption.body ?? ""}
                resolveToken={resolveToken}
                ariaLabel={t("common.preview")}
              />
            </div>
          )}
        </div>
      )}

      {isOpen && hoveredPreview && hoverPlacement && (
        <div
          role="tooltip"
          style={{
            position: "fixed",
            top: hoverPlacement.top,
            bottom: hoverPlacement.bottom,
            left: hoverPlacement.left,
            width: hoverPlacement.width,
            maxHeight: hoverPlacement.maxHeight,
            zIndex: 100001
          }}
          className="pointer-events-none overflow-y-auto rounded-xl border border-gray-200 bg-white shadow-theme-lg dark:border-gray-700 dark:bg-gray-900"
        >
          <RichTextPreview
            html={hoveredPreview.option.body ?? ""}
            resolveToken={resolveToken}
            ariaLabel={t("common.preview")}
          />
        </div>
      )}
    </div>
  );
};

export default CustomizableSelect;
