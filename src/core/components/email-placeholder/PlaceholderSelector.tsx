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
import React, { useEffect, useId, useLayoutEffect, useMemo, useRef, useState } from "react";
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
import {
  computePanelPlacement,
  type PanelAlignment,
  type PanelMetrics,
  type PanelPlacement
} from "@/core/utils/floatingPanel";

/** How many fields the chips row offers. */
const QUICK_PICK_COUNT = 6;

/**
 * The fields a case-escalation message needs, in the order they usually read.
 *
 * Case number identifies the case; type and priority say how urgent it is; status
 * is where it stands; SLA is the deadline an escalation is about; opened-at is when
 * it arrived. These are the six an admin reaches for, so they are the ones shown
 * without opening anything.
 */
const QUICK_PICK_KEYS = ["id", "typeName", "priority", "status", "sla", "openedAt"] as const;

/** Panel metrics in px. 24rem is the width this panel has always had. */
const PANEL_METRICS: PanelMetrics = {
  maxWidth: 384,
  maxHeight: 384,
  minHeight: 200,
  gap: 8,
  viewportMargin: 8
};

/**
 * Where to draw the panel for a given trigger, in viewport coordinates.
 *
 * The maths lives in `@/core/utils/floatingPanel` so it can be tested without a
 * browser; this wrapper only reads the DOM values it needs.
 */
const measurePanelPlacement = (
  trigger: HTMLButtonElement | null,
  align: PanelAlignment
): PanelPlacement | null => {
  if (!trigger) {
    return null;
  }
  return computePanelPlacement(
    trigger.getBoundingClientRect(),
    { width: window.innerWidth, height: window.innerHeight },
    align,
    PANEL_METRICS
  );
};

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
  /**
   * What this instance renders.
   *
   * `"panel"` (default) is the trigger + popover, for use beside a field.
   * `"chips"` renders the quick picks inline and nothing else — that is how the
   * rich text editor shows its most-used fields OUTSIDE the toolbar, so the common
   * case needs no popover at all.
   */
  variant?: "panel" | "chips";
  /**
   * Extra classes for the trigger button (`variant="panel"` only).
   *
   * This selector sizes itself with padding, so it renders shorter than an `h-11` input
   * sitting beside it. A caller that wants the two to line up passes `h-11` here rather
   * than reaching into the component's internals.
   */
  triggerClassName?: string;
}

const PlaceholderSelector: React.FC<PlaceholderSelectorProps> = ({
  source,
  onSelect,
  disabled = false,
  fieldLabel,
  align = "start",
  variant = "panel",
  triggerClassName = ""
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
  // rather than `absolute` on purpose: inside the Message Template modal (which
  // scrolls) an absolutely positioned panel is clipped by the modal's overflow and
  // runs off the screen edge, and no amount of `left`/`right` classes can keep a
  // 24rem panel inside a 390px phone. Measuring the trigger and clamping to the
  // viewport is the only version that is correct in both places.
  const [placement, setPlacement] = useState<PanelPlacement | null>(null);

  // The panel opens straight into the searchable list (there is no "show all"
  // step): one click on the trigger, then type or pick. Focus lands in the search
  // field so a keyboard user can filter immediately.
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
  /**
   * The handful offered as one-click chips outside the toolbar.
   *
   * Chosen for CASE ESCALATION, not by backend order: an escalation email has to
   * say which case it is, what kind and how urgent, where it stands, how much time
   * is left and when it came in. Anything missing from the payload is filled from
   * the rest of the list, so a renamed key degrades instead of leaving a gap.
   */
  const quickPlaceholders = useMemo(() => {
    const byKey = new Map(source.placeholders.map((placeholder) => [placeholder.key, placeholder]));
    const picked = QUICK_PICK_KEYS.flatMap((key) => {
      const placeholder = byKey.get(key);
      if (!placeholder) {
        return [];
      }
      byKey.delete(key);
      return [placeholder];
    });
    const remaining = source.placeholders.filter((placeholder) => byKey.has(placeholder.key));
    return [...picked, ...remaining].slice(0, QUICK_PICK_COUNT);
  }, [source.placeholders]);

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

  // The inline mode is the quick-pick strip and nothing else: no trigger, no
  // popover. It renders the same buttons the panel used to show, so the most-used
  // fields are one click away without opening anything.
  if (variant === "chips") {
    if (disabled) {
      return null;
    }
    return (
      <div className="flex flex-wrap items-center gap-1.5">
        <span className="text-[0.7rem] font-semibold uppercase tracking-wider text-gray-400 dark:text-gray-500">
          {t("crud.email_placeholder.quick.label")}
        </span>
        {source.isLoading ? (
          <span role="status" className="text-xs text-gray-500 dark:text-gray-400">
            {t("crud.email_placeholder.loading")}
          </span>
        ) : source.isError ? (
          <span className="text-xs text-red-500 dark:text-red-400">
            {t("crud.email_placeholder.error")}
          </span>
        ) : !hasPlaceholders ? (
          <span className="text-xs text-gray-500 dark:text-gray-400">
            {t("crud.email_placeholder.empty.title")}
          </span>
        ) : (
          quickPlaceholders.map((placeholder) => {
            const label = resolveEmailPlaceholderLabel(placeholder, language);
            return (
              <button
                key={placeholder.key}
                type="button"
                onClick={() => onSelect(placeholder.token)}
                // The label only — the tooltip must not teach the `{{key}}` syntax,
                // because the field is meant to be inserted, never typed.
                title={label}
                className="rounded-md bg-gray-50 px-2 py-1 text-xs font-medium text-gray-700 ring-1 ring-inset ring-gray-200 transition hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:bg-white/[0.04] dark:text-gray-300 dark:ring-gray-700 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
              >
                {label}
              </button>
            );
          })
        )}
      </div>
    );
  }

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
        className={`inline-flex items-center justify-center gap-2 rounded-lg bg-white px-3 py-2.5 text-xs font-medium text-gray-700 ring-1 ring-inset ring-gray-300 transition hover:bg-gray-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 disabled:cursor-not-allowed disabled:opacity-50 dark:bg-gray-800 dark:text-gray-400 dark:ring-gray-700 dark:hover:bg-white/[0.03] dark:hover:text-gray-300 ${triggerClassName}`}
      >
        <PlusIcon className="h-4 w-4 fill-current" />
        {t("crud.email_placeholder.trigger")}
      </button>

      {isOpen && placement && (
        <div
          role="dialog"
          aria-label={dialogLabel}
          // Fixed with measured coordinates: `absolute` here was clipped by the
          // Email Template modal's scroll box and ran off a narrow screen (see
          // `measurePanelPlacement`). Only one of `top`/`bottom` is ever set.
          style={{
            top: placement.top,
            bottom: placement.bottom,
            left: placement.left,
            width: placement.width,
            maxHeight: placement.maxHeight
          }}
          className="fixed z-50 flex flex-col overflow-hidden rounded-xl border border-gray-200 bg-white shadow-theme-lg dark:border-gray-800 dark:bg-gray-dark"
        >
          <div className="border-b border-gray-100 p-3 dark:border-gray-800">
            <p className="text-sm font-medium text-gray-900 dark:text-white">
              {t("crud.email_placeholder.title")}
            </p>
            {/* Says what the thing IS, for an admin who has never met the word for it. */}
            <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
              {t("crud.email_placeholder.hint")}
            </p>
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
            ) : (
              <>
                <div className="px-1 pb-2">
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

                {visibleGroups.length === 0 ? (
                  <p className="px-2 py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                    {t("crud.email_placeholder.empty_search", { term: search.trim() })}
                  </p>
                ) : (
                  visibleGroups.map((group) => (
                    // One SECTION per backend group (CMS, CRM, ...). The fields come
                    // from different modules and reading them as one long list made
                    // them look mixed together; a header per group — with its own
                    // count and divider, pinned while the list scrolls — keeps each
                    // module's fields in their own block.
                    <section
                      key={group.category || "__ungrouped"}
                      className="mb-3 last:mb-0"
                      aria-label={group.category || undefined}
                    >
                      {group.category && (
                        <h4 className="sticky top-0 z-10 mb-1 flex items-center justify-between gap-2 bg-white px-2 pb-1.5 pt-1 text-xs font-semibold uppercase tracking-wider text-gray-600 dark:bg-gray-dark dark:text-gray-300">
                          <span>{group.category}</span>
                          <span className="text-[0.65rem] font-medium normal-case tracking-normal text-gray-400 dark:text-gray-500">
                            {group.placeholders.length}
                          </span>
                        </h4>
                      )}
                      <ul className="border-t border-gray-200 dark:border-gray-700">
                        {group.placeholders.map((placeholder) => (
                          <li key={placeholder.key}>
                            <button
                              type="button"
                              onClick={() => handleSelect(placeholder.token)}
                              // The label is the only thing shown — not in the text and
                              // not in the tooltip. The `{{key}}` form is an internal
                              // wire detail: admins insert fields, they never type them.
                              title={resolveEmailPlaceholderLabel(placeholder, language)}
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
                              {placeholder.example && (
                                <span className="text-[0.7rem] italic text-gray-400 dark:text-gray-500">
                                  {t("crud.email_placeholder.example", { value: placeholder.example })}
                                </span>
                              )}
                            </button>
                          </li>
                        ))}
                      </ul>
                    </section>
                  ))
                )}
              </>
            )}
          </div>

          <div className="flex items-center justify-end gap-2 border-t border-gray-100 p-2 dark:border-gray-800">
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
