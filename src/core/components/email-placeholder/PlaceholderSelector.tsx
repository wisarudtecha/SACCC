// src/core/components/email-placeholder/PlaceholderSelector.tsx
//
// Reusable Placeholder Selector: a trigger button that opens a searchable list of
// the placeholder variables the backend defines, grouped by category when the
// payload provides one.
//
// Deliberately PRESENTATIONAL: it is handed a `EmailPlaceholderSource` and reports
// a chosen token through `onSelect`. It knows nothing about escalation levels,
// subjects or email bodies, so the same component can be wired to the Email Body
// editor in a later phase without a second implementation.
//
// What it does NOT do:
//   - it does not insert anything itself (the caller owns the field and its caret
//     — see `insertPlaceholderToken` in `@/core/utils/emailPlaceholderInsertion`);
//   - it does not invent categories, labels or descriptions — only what the
//     payload carries is rendered, and a payload without categories renders one
//     ungrouped list;
//   - it does not call the API on search — filtering is client-side over the
//     fetched collection, because there is no backend search operation.
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { PlusIcon } from "@/core/icons";
import Input from "@/core/components/form/input/InputField";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  filterEmailPlaceholders,
  groupEmailPlaceholders,
  resolveEmailPlaceholderLabel
} from "@/core/utils/emailPlaceholder";
import type { EmailPlaceholderSource } from "@/core/components/email-placeholder/useEmailPlaceholders";

export interface PlaceholderSelectorProps {
  /** Shared placeholder collection plus its read state. */
  source: EmailPlaceholderSource;
  /** Receives the token to insert, exactly as the backend defines it. */
  onSelect: (token: string) => void;
  disabled?: boolean;
  /**
   * Accessible name of the field being edited (e.g. "Level 1 email subject"), used
   * to announce which field the dialog belongs to. Optional so the selector can be
   * used without one.
   */
  fieldLabel?: string;
  /**
   * Which edge of the trigger the panel lines up with.
   *
   * `"start"` (default) opens to the right of the trigger, which suits a trigger at
   * the LEFT of a field. A trigger that sits at the right edge of a bounded
   * container — the rich text editor's toolbar, inside a modal — must use
   * `"end"`, or the 24rem panel runs off the container and past the window edge.
   */
  align?: "start" | "end";
}

const PlaceholderSelector: React.FC<PlaceholderSelectorProps> = ({
  source,
  onSelect,
  disabled = false,
  fieldLabel,
  align = "start"
}) => {
  const { t, language } = useTranslation();

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");

  // Unique per instance: several fields may render a selector, and duplicate ids
  // would break the label association for all but the first.
  const searchId = useId();

  const containerRef = useRef<HTMLDivElement>(null);
  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

  // Where the panel is drawn, in VIEWPORT coordinates. It is `position: fixed`
  // rather than `absolute` on purpose: inside the Email Template modal (which
  // scrolls) an absolutely positioned panel is clipped by the modal's overflow and
  // runs off the screen edge, and no amount of `left`/`right` classes can keep a
  // 24rem panel inside a 390px phone. Measuring the trigger and clamping to the
  // viewport is the only version that is correct in both places.
  const [placement, setPlacement] = useState<PanelPlacement | null>(null);

  // Reset the search each time the dialog opens, and move focus into it so a
  // keyboard user lands where they can type.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setSearch("");
    const frame = requestAnimationFrame(() => searchRef.current?.focus());
    return () => cancelAnimationFrame(frame);
  }, [isOpen]);

  // Position the panel when it opens, and keep it attached to the trigger when the
  // page or the surrounding modal scrolls or the window resizes. Measured in a
  // layout effect so the first paint is already in the right place.
  useLayoutEffect(() => {
    if (!isOpen) {
      setPlacement(null);
      return;
    }

    const update = () => setPlacement(measurePanelPlacement(triggerRef.current, align));
    update();

    window.addEventListener("resize", update);
    // Capture, because the scrolling element is usually the modal body, not the
    // window - a bubbling listener would never fire.
    window.addEventListener("scroll", update, true);
    return () => {
      window.removeEventListener("resize", update);
      window.removeEventListener("scroll", update, true);
    };
  }, [isOpen, align]);

  // Click outside closes. The trigger lives inside the container, so its own
  // click still toggles instead of closing and immediately reopening.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handlePointerDown = (event: MouseEvent) => {
      if (containerRef.current && !containerRef.current.contains(event.target as Node)) {
        setIsOpen(false);
      }
    };
    document.addEventListener("mousedown", handlePointerDown);
    return () => document.removeEventListener("mousedown", handlePointerDown);
  }, [isOpen]);

  const groups = useMemo(() => groupEmailPlaceholders(source.placeholders), [source.placeholders]);
  const visibleGroups = useMemo(() => {
    const matching = filterEmailPlaceholders(source.placeholders, search);
    const matchingKeys = new Set(matching.map((placeholder) => placeholder.key));
    return groups
      .map((group) => ({
        ...group,
        placeholders: group.placeholders.filter((placeholder) => matchingKeys.has(placeholder.key))
      }))
      .filter((group) => group.placeholders.length > 0);
  }, [groups, search, source.placeholders]);

  const hasPlaceholders = source.placeholders.length > 0;
  const dialogLabel = fieldLabel
    ? `${t("crud.email_placeholder.title")} — ${fieldLabel}`
    : t("crud.email_placeholder.title");

  const closeWithFocus = () => {
    setIsOpen(false);
    // Focus returns to the trigger only when the selection was abandoned; after a
    // selection the caller moves focus to the field it just edited.
    triggerRef.current?.focus();
  };

  const handleSelect = (token: string) => {
    onSelect(token);
    setIsOpen(false);
  };

  return (
    <div
      ref={containerRef}
      className="relative inline-flex"
      onKeyDown={(event) => {
        if (event.key === "Escape" && isOpen) {
          event.stopPropagation();
          closeWithFocus();
        }
      }}
    >
      <button
        ref={triggerRef}
        type="button"
        onClick={() => setIsOpen((open) => !open)}
        disabled={disabled}
        aria-haspopup="dialog"
        aria-expanded={isOpen}
        className="inline-flex items-center justify-center gap-2 rounded-lg bg-white px-3 py-2.5 text-xs font-medium text-gray-700 ring-1 ring-inset ring-gray-300 transition hover:bg-gray-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700 dark:hover:bg-white/[0.03] dark:hover:text-gray-300"
      >
        <PlusIcon className="h-4 w-4 fill-current" />
        {t("crud.email_placeholder.trigger")}
      </button>

      {isOpen && (
        <div
          role="dialog"
          aria-label={dialogLabel}
          // `max-h` is capped against the viewport as well as 24rem, so a short
          // window scrolls the LIST instead of pushing the panel off screen; the
          // `align` prop keeps it inside a container that ends at the trigger.
          className={`absolute top-full z-50 mt-2 flex max-h-[min(24rem,70vh)] w-[min(24rem,calc(100vw-2rem))] flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-theme-lg dark:border-gray-800 dark:bg-gray-dark ${
            align === "end" ? "right-0" : "left-0"
          }`}
        >
          <div className="border-b border-gray-100 p-3 dark:border-gray-800">
            <label
              htmlFor={searchId}
              className="mb-1 block text-xs font-medium text-gray-700 dark:text-gray-300"
            >
              {t("crud.email_placeholder.search.label")}
            </label>
            <Input
              ref={searchRef}
              id={searchId}
              type="search"
              value={search}
              onChange={(event) => setSearch(event.target.value)}
              placeholder={t("crud.email_placeholder.search.placeholder")}
            />
          </div>

          <div className="min-h-0 flex-1 overflow-y-auto p-2">
            {source.isLoading ? (
              <p role="status" className="px-2 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                {t("crud.email_placeholder.loading")}
              </p>
            ) : source.isError ? (
              <div className="px-2 py-6 text-center">
                <p role="alert" className="mb-3 text-sm text-red-500 dark:text-red-400">
                  {t("crud.email_placeholder.error")}
                </p>
                <Button onClick={source.refetch} variant="primary" size="xs">
                  {t("common.retry")}
                </Button>
              </div>
            ) : !hasPlaceholders ? (
              <div className="px-2 py-6 text-center">
                <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                  {t("crud.email_placeholder.empty.title")}
                </p>
                <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                  {t("crud.email_placeholder.empty.hint")}
                </p>
              </div>
            ) : visibleGroups.length === 0 ? (
              <p className="px-2 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                {t("crud.email_placeholder.empty_search", { term: search.trim() })}
              </p>
            ) : (
              visibleGroups.map((group) => (
                <div key={group.category || "__ungrouped"} className="mb-2 last:mb-0">
                  {/* A payload without categories renders no heading at all. */}
                  {group.category && (
                    <p className="px-2 pb-1 text-[0.65rem] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
                      {group.category}
                    </p>
                  )}
                  <ul>
                    {group.placeholders.map((placeholder) => (
                      <li key={placeholder.key}>
                        <button
                          type="button"
                          onClick={() => handleSelect(placeholder.token)}
                          title={placeholder.token}
                          className="flex w-full flex-col items-start gap-0.5 rounded-md px-2 py-2 text-left transition hover:bg-gray-100 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:hover:bg-white/[0.05]"
                        >
                          <span className="text-sm font-medium text-gray-900 dark:text-white">
                            {resolveEmailPlaceholderLabel(placeholder, language)}
                          </span>
                          {placeholder.description && (
                            <span className="text-xs text-gray-500 dark:text-gray-400">
                              {placeholder.description}
                            </span>
                          )}
                          <code className="rounded bg-gray-100 px-1 py-0.5 text-[0.7rem] text-gray-600 dark:bg-gray-800 dark:text-gray-300">
                            {placeholder.token}
                          </code>
                          {placeholder.example && (
                            <span className="text-[0.7rem] italic text-gray-400 dark:text-gray-500">
                              {t("crud.email_placeholder.example", { value: placeholder.example })}
                            </span>
                          )}
                        </button>
                      </li>
                    ))}
                  </ul>
                </div>
              ))
            )}
          </div>

          <div className="flex items-center justify-end border-t border-gray-100 p-2 dark:border-gray-800">
            <Button onClick={closeWithFocus} variant="outline" size="xs">
              {t("crud.email_placeholder.action.close")}
            </Button>
          </div>
        </div>
      )}
    </div>
  );
};

export default PlaceholderSelector;
