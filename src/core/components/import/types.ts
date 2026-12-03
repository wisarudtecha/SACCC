// /src/core/components/import/types.ts
/**
 * What a module hands the shared import dialog.
 *
 * Split from `@/core/types/import` on purpose: that file describes the flow
 * (framework-free, so the hook can use it), this one adds the presentation a dialog
 * needs - the title, the template link and the module's result panel. Keeping
 * `ReactNode` out of the flow types means the hook can be reasoned about without
 * React.
 */
import type { ComponentType } from "react";
import type { ImportDefinition } from "@/core/types/import";

export interface ImportResultRenderProps<TResult> {
  /** Whatever the definition's `mapResult` produced, or null. */
  result: TResult | null;
  /** The success sentence the flow settled on. */
  message: string;
  /** Clears the dialog back to its starting state. */
  onStartNew: () => void;
}

export interface ImportDialogDefinition<TResult = unknown> extends ImportDefinition<TResult> {
  /** Dialog heading, in the module's own wording. */
  title: string;
  /** Optional sentence under the heading. */
  description?: string;
  /**
   * The template's URL, or null while none is configured - null hides the download
   * action rather than rendering a link that goes nowhere.
   */
  templateUrl?: string | null;
  /**
   * The module's result panel. Omitted, the dialog shows a plain success block -
   * which is the honest fallback, because this layer knows nothing about what the
   * response's counters mean.
   *
   * A component type rather than a `(props) => ReactNode` function so the module can
   * use hooks inside its panel: the dialog renders it as `<Result {...props} />`.
   */
  renderResult?: ComponentType<ImportResultRenderProps<TResult>>;
}
