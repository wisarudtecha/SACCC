// src/core/components/email-placeholder/PlaceholderSelector.tsx
//
// Reusable Placeholder Selector: a trigger button that opens a full-height right-side
// drawer listing the placeholder variables the backend defines, grouped by category and
// rendered as token badges.
//
// Deliberately PRESENTATIONAL: it is handed a `EmailPlaceholderSource` and reports
// a chosen token through `onSelect`. It knows nothing about escalation levels,
// subjects or email bodies, so the same component can be wired to the Email Body
// editor without a second implementation.
//
// What it does NOT do:
//   - it does not insert anything itself (the caller owns the field and its caret
//     — see `insertPlaceholderToken` in `@/core/utils/emailPlaceholderInsertion`);
//   - it does not invent categories, labels or descriptions — only what the
//     payload carries is rendered, and a payload without categories renders one
//     "General" group;
//   - it does not call the API on search — filtering is client-side over the
//     fetched collection, because there is no backend search operation.
//
// The drawer follows the SendEmailDrawer overlay contract: a fixed right-side panel
// rendered in a portal (so a surrounding modal cannot clip it), focus moved into the
// panel on open and returned to the trigger on close, and Escape closing only this
// layer (capture phase + stopPropagation, like SendEmailDrawer).
import React, { useEffect, useId, useMemo, useRef, useState } from "react";
import { createPortal } from "react-dom";
import { CloseIcon, PlusIcon } from "@/core/icons";
import Input from "@/core/components/form/input/InputField";
import Button from "@/core/components/ui/button/Button";
import { useTranslation } from "@/core/hooks/useTranslation";
import {
  filterEmailPlaceholders,
  groupEmailPlaceholders,
  resolveEmailPlaceholderLabel
} from "@/core/utils/emailPlaceholder";
import type { EmailPlaceholderGroup } from "@/core/types/emailPlaceholder";
import type { EmailPlaceholderSource } from "./useEmailPlaceholders";

/** How many fields the chips row offers. */
const QUICK_PICK_COUNT = 6;

/**
 * The fields a case-escalation message needs, in the order they usually read.
 */
const QUICK_PICK_KEYS = ["id", "typeName", "priority", "status", "sla", "openedAt"] as const;

/** Group key for records the payload did not categorise. */
const UNGROUPED_GROUP_KEY = "__ungrouped";

const groupKeyOf = (group: EmailPlaceholderGroup): string =>
  group.category || UNGROUPED_GROUP_KEY;

export interface PlaceholderSelectorProps {
  /** Shared placeholder collection plus its read state. */
  source: EmailPlaceholderSource;
  /** Receives the token to insert, exactly as the backend defines it. */
  onSelect: (token: string) => void;
  disabled?: boolean;
  /**
   * Accessible name of the field being edited (e.g. "Subject"), used to announce
   * which field the dialog belongs to.
   */
  fieldLabel?: string;
  /**
   * What this instance renders.
   *
   * `"panel"` (default) is the trigger + right-side drawer, for use beside a field.
   * `"chips"` renders the quick picks inline and nothing else.
   */
  variant?: "panel" | "chips";
  /**
   * Extra classes for the trigger button (`variant="panel"` only).
   */
  triggerClassName?: string;
}

const PlaceholderSelector: React.FC<PlaceholderSelectorProps> = ({
  source,
  onSelect,
  disabled = false,
  fieldLabel,
  variant = "panel",
  triggerClassName = ""
}) => {
  const { t, language } = useTranslation();

  const [isOpen, setIsOpen] = useState(false);
  const [search, setSearch] = useState("");
  /**
   * `null` means "default": only the first VISIBLE group is expanded. Any explicit
   * toggle writes an array, so collapsing every group is a state the admin can reach.
   */
  const [expandedGroupKeys, setExpandedGroupKeys] = useState<string[] | null>(null);

  // Unique per instance: several fields may render a selector, and duplicate ids
  // would break the label association for all but the first.
  const searchId = useId();
  const groupIdBase = useId();

  const triggerRef = useRef<HTMLButtonElement>(null);
  const searchRef = useRef<HTMLInputElement>(null);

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
  const canSearch = hasPlaceholders && !source.isLoading && !source.isError;

  // Opening starts fresh: empty search, and the default first-group expansion.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    setSearch("");
    setExpandedGroupKeys(previous => (previous === null ? previous : null));
  }, [isOpen]);

  // The first visible group is the default expanded one; searching resets the choice
  // so the first matching group is open and the rest stay collapsed.
  useEffect(() => {
    setExpandedGroupKeys(previous => (previous === null ? previous : null));
  }, [search]);

  // Focus the search box without scrolling the panel; retried when the input appears
  // after the placeholder read settles.
  useEffect(() => {
    if (!isOpen || !canSearch) {
      return;
    }
    const frame = requestAnimationFrame(() =>
      searchRef.current?.focus({ preventScroll: true })
    );
    return () => cancelAnimationFrame(frame);
  }, [isOpen, canSearch]);

  // Escape closes THIS layer only. Capture phase + stopPropagation keeps a dialog
  // underneath (e.g. Message Template form) from treating the same keypress as its own
  // close.
  useEffect(() => {
    if (!isOpen) {
      return;
    }
    const handleKeyDown = (event: KeyboardEvent) => {
      if (event.key !== "Escape") {
        return;
      }
      event.stopPropagation();
      setIsOpen(false);
      triggerRef.current?.focus();
    };
    document.addEventListener("keydown", handleKeyDown, true);
    return () => document.removeEventListener("keydown", handleKeyDown, true);
  }, [isOpen]);

  /**
   * The handful offered as one-click chips outside the toolbar.
   *
   * Chosen for CASE ESCALATION, not by backend order; anything missing from the
   * payload is filled from the rest of the list.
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

  const resolvedExpandedKeys =
    expandedGroupKeys ?? (visibleGroups.length > 0 ? [groupKeyOf(visibleGroups[0])] : []);

  const toggleGroup = (key: string) => {
    setExpandedGroupKeys(previous => {
      const current = previous ?? resolvedExpandedKeys;
      return current.includes(key)
        ? current.filter(item => item !== key)
        : [...current, key];
    });
  };

  // The inline mode is the quick-pick strip and nothing else.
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
                className="inline-flex min-h-8 items-center rounded-full bg-gray-50 px-3 py-1.5 text-xs font-medium text-gray-700 ring-1 ring-inset ring-gray-200 transition hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:bg-white/[0.04] dark:text-gray-300 dark:ring-gray-700 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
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
    <div className="relative inline-flex">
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

      {isOpen &&
        createPortal(
          <div className="fixed inset-0 z-[100000] flex justify-end" role="presentation">
            <div
              data-testid="placeholder-panel-backdrop"
              className="absolute inset-0 bg-gray-900/40 backdrop-blur-[2px]"
              onClick={closeWithFocus}
            />
            <div
              role="dialog"
              aria-modal="true"
              aria-label={dialogLabel}
              className="relative flex h-full w-full flex-col bg-white shadow-theme-xl outline-none dark:bg-gray-900 sm:max-w-2xl"
            >
              <header className="flex items-start justify-between gap-3 border-b border-gray-200 px-4 py-3 dark:border-gray-800">
                <div className="min-w-0">
                  <p className="text-base font-semibold text-gray-900 dark:text-white">
                    {t("crud.email_placeholder.title")}
                  </p>
                  {/* Says what the thing IS, for an admin who has never met the word for it. */}
                  <p className="mt-0.5 text-xs text-gray-500 dark:text-gray-400">
                    {t("crud.email_placeholder.hint")}
                  </p>
                </div>
                <button
                  type="button"
                  onClick={closeWithFocus}
                  aria-label={t("crud.email_placeholder.action.close")}
                  className="inline-flex h-9 w-9 shrink-0 items-center justify-center rounded-full bg-gray-100 text-gray-500 transition hover:bg-gray-200 hover:text-gray-800 focus:outline-hidden focus:ring-3 focus:ring-brand-500/30 dark:bg-gray-800 dark:text-gray-400 dark:hover:bg-gray-700 dark:hover:text-white"
                >
                  <CloseIcon className="h-4 w-4" />
                </button>
              </header>

              {canSearch && (
                <div className="border-b border-gray-100 px-4 py-3 dark:border-gray-800">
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
              )}

              <div className="min-h-0 flex-1 overflow-y-auto p-4">
                {source.isLoading ? (
                  <p
                    role="status"
                    className="py-6 text-center text-sm text-gray-500 dark:text-gray-400"
                  >
                    {t("crud.email_placeholder.loading")}
                  </p>
                ) : source.isError ? (
                  <div className="py-6 text-center">
                    <p role="alert" className="mb-3 text-sm text-red-500 dark:text-red-400">
                      {t("crud.email_placeholder.error")}
                    </p>
                    <Button onClick={source.refetch} variant="primary" size="xs">
                      {t("common.retry")}
                    </Button>
                  </div>
                ) : !hasPlaceholders ? (
                  <div className="py-6 text-center">
                    <p className="text-sm font-medium text-gray-600 dark:text-gray-300">
                      {t("crud.email_placeholder.empty.title")}
                    </p>
                    <p className="mt-1 text-xs text-gray-500 dark:text-gray-400">
                      {t("crud.email_placeholder.empty.hint")}
                    </p>
                  </div>
                ) : visibleGroups.length === 0 ? (
                  <p className="py-6 text-center text-sm text-gray-500 dark:text-gray-400">
                    {t("crud.email_placeholder.empty_search", { term: search.trim() })}
                  </p>
                ) : (
                  visibleGroups.map((group) => {
                    const groupKey = groupKeyOf(group);
                    const isExpanded = resolvedExpandedKeys.includes(groupKey);
                    const listId = `${groupIdBase}-${groupKey}`;
                    const groupLabel =
                      group.category || t("crud.email_placeholder.group.ungrouped");

                    return (
                      <section key={groupKey} className="mb-3 last:mb-0">
                        <button
                          type="button"
                          aria-expanded={isExpanded}
                          aria-controls={listId}
                          onClick={() => toggleGroup(groupKey)}
                          className="flex min-h-9 w-full items-center justify-between gap-2 rounded-md px-2 py-1.5 text-left text-xs font-semibold uppercase tracking-wider text-gray-600 transition hover:bg-gray-50 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:text-gray-300 dark:hover:bg-white/[0.04]"
                        >
                          <span className="inline-flex items-center gap-2">
                            <span aria-hidden="true" className="text-gray-400">
                              {isExpanded ? "▾" : "▸"}
                            </span>
                            {groupLabel}
                          </span>
                          <span className="text-[0.65rem] font-medium normal-case tracking-normal text-gray-400 dark:text-gray-500">
                            {group.placeholders.length}
                          </span>
                        </button>

                        {isExpanded && (
                          <ul id={listId} className="mt-2 flex flex-wrap gap-2">
                            {group.placeholders.map((placeholder) => {
                              const label = resolveEmailPlaceholderLabel(placeholder, language);
                              const description = (placeholder.description ?? "").trim();
                              const tooltip =
                                description && !description.includes("{{")
                                  ? description
                                  : label;
                              return (
                                <li key={placeholder.key}>
                                  <button
                                    type="button"
                                    onClick={() => handleSelect(placeholder.token)}
                                    // The label only — the tooltip must not teach the
                                    // `{{key}}` syntax.
                                    title={tooltip}
                                    className="inline-flex min-h-8 items-center justify-center rounded-full bg-gray-50 px-3 py-1.5 text-left text-xs font-medium text-gray-700 ring-1 ring-inset ring-gray-200 transition hover:bg-brand-50 hover:text-brand-700 hover:ring-brand-300 focus:outline-hidden focus:ring-3 focus:ring-brand-500/20 dark:bg-white/[0.04] dark:text-gray-300 dark:ring-gray-700 dark:hover:bg-brand-500/15 dark:hover:text-brand-300"
                                  >
                                    {label}
                                  </button>
                                </li>
                              );
                            })}
                          </ul>
                        )}
                      </section>
                    );
                  })
                )}
              </div>
            </div>
          </div>,
          document.body
        )}
    </div>
  );
};

export default PlaceholderSelector;
