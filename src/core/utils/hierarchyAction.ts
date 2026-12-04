// /src/core/utils/hierarchyAction.ts
/**
 * Language-independent identification of a hierarchy action.
 *
 * The delete-with-children rule (disabled button + the explanation tooltip) has to
 * know which action IS delete. It used to ask the label - `label.includes("delete")` -
 * which is only true in the English catalogue: in Thai/Chinese the button was still
 * disabled (the rule also checked `key`) but the tooltip never rendered, so a row
 * silently refused to explain itself.
 *
 * `key` is the contract (see `HierarchyAction.key`); the label check is kept only as
 * a fallback for actions configured without one.
 */
import type { HierarchyAction } from "@/core/types/hierarchy";

type ActionIdentity = Pick<HierarchyAction, "key" | "label">;

/**
 * Whether this action is delete.
 *
 * A key, when present, is authoritative: an action keyed `delete-all` with the label
 * "Delete all drafts" is NOT the row delete and must not inherit its disabled state.
 * The label is consulted only for actions configured without a key at all.
 */
export const isDeleteAction = (action: ActionIdentity): boolean => {
  const key = action.key?.trim().toLowerCase();

  if (key) {
    return key === "delete";
  }

  return action.label.trim().toLowerCase().includes("delete");
};
