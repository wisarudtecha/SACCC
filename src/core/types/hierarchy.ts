// /src/types/hierarchy.ts
export interface HierarchyAction {
  /**
   * Stable identifier for the action, independent of the UI language.
   *
   * Set it for "delete": the delete-with-children rule (disabled button + the
   * explanation tooltip) matches on this key, because the label is translated and
   * `label.includes("delete")` is false in every non-English catalogue. The label is
   * still checked as a fallback for actions configured without a key.
   */
  key?: string;
  label: string;
  /** Rendered in place of `label` inside the button; `label` still backs the title/aria-label. */
  icon?: React.ReactNode;
  size?: "xs" | "sm" | "md" | "lg";
  variant: "primary" | "secondary" | "success" | "error" | "warning" | "info" | "light" | "dark" | "outline" | "ghost";
  onClick: (item: HierarchyItem) => void;
  showWhen?: (item: HierarchyItem) => boolean;
  /** Visually flags the button (e.g. a pending-regeneration nudge) without hiding/disabling it. */
  highlightWhen?: (item: HierarchyItem) => boolean;
}

export interface HierarchyAnalytics {
  slaCompliance?: number;
  usageCount?: number;
  [key: string]: unknown;
}

export interface LevelConfig {
  actions: HierarchyAction[];
  canHaveChildren?: boolean;
  childCountLabel?: {
    plural: string;
    singular: string;
  };
  collapseIcon?: React.ReactNode;
  createChildLabel?: string;
  emptyChildrenMessage?: string;
  expandIcon?: React.ReactNode;
  icon?: React.ReactNode;
  /** Rendered before the "Create Child" button, e.g. a row-scoped utility action. */
  leadingActions?: HierarchyAction[];
  metadataDisplay?: {
    showChildCount?: boolean;
    showMetadata?: boolean;
    customMetadataFormatter?: (item: HierarchyItem, childCount: number) => string[];
  };
  styling?: {
    backgroundColor?: string;
    borderColor?: string;
    indentSize?: number;
  };
}

export interface PriorityLevel {
  color: string;
  label: string;
  value: string | number;
}

export interface HierarchyConfig {
  // childActions?: HierarchyAction[];
  // childIcon?: React.ReactNode;
  // collapseIcon?: React.ReactNode;
  defaultExpanded?: string[];
  displayFields: {
    metadataFields?: string[];
    primaryLabel: string;
    secondaryLabel?: string;
    customLabel?: string;
  };
  // expandIcon?: React.ReactNode;
  levels: LevelConfig[]; // Configuration for each level [0, 1, 2, ...]
  maxLevels?: number;
  // parentActions?: HierarchyAction[];
  // parentIcon?: React.ReactNode;
  priorityLevels?: PriorityLevel[];
  showInactiveLabel?: boolean;
}

export interface HierarchyItem {
  id: string | number;
  active: boolean;
  icon?: string | React.ReactNode;
  level?: number; // 0 = root, 1 = first child, 2 = second child, etc.
  metadata?: Record<string, unknown>;
  name: string;
  secondaryName?: string;
  customName?: string;
  parentId?: string | number | null; // null for root items
  priority?: string | number;
  createdAt?: string;
  updatedAt?: string;
}
