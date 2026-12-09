// src/core/components/rich-text/richTextTokenChips.ts
//
// Renders `{{key}}` tokens as removable badges — WITHOUT changing the document.
//
// The requirement this satisfies: the admin must see the field's translated label
// ("Country" / "ประเทศ"), be able to delete it with an ×, and still be able to
// format it like ordinary text — while the HTML that reaches the backend stays
// exactly `{{country}}`, as the API examples use.
//
// That combination rules out an inline node (an atom cannot take bold/italic from
// the surrounding selection, and its `renderHTML` would wrap the token in a
// `<span>`, changing the wire format). So the token stays TEXT and this plugin only
// decorates the range:
//
//   - an INLINE decoration draws a `span.rc-token` over it, carrying the localized
//     label in `data-label` (the CSS shows that label instead of the raw braces);
//   - a WIDGET decoration right after it draws the × control, which deletes that
//     exact range;
//   - `getHTML()` ignores both, because decorations live in the view only.
//
// Formatting therefore behaves normally: select the badge, press Bold, and the
// document becomes `<strong>{{country}}</strong>`.
import { Extension } from "@tiptap/react";
import type { Node as ProseMirrorNode } from "@tiptap/pm/model";
import { Plugin, PluginKey } from "@tiptap/pm/state";
import { Decoration, DecorationSet } from "@tiptap/pm/view";
import { findTextTokens, type TextToken } from "./richTextTokens";

export interface TokenChipsOptions {
  /** Localized label for a key, or null to leave that token as raw text. */
  resolveLabel: (key: string) => string | null;
  /** Accessible name for a badge's remove control. */
  renderRemoveLabel: (label: string) => string;
}

const TOKEN_CHIPS_PLUGIN_KEY = new PluginKey("tokenChips");

/** The × control that deletes one token range. */
const createRemoveControl = (from: number, to: number, removeLabel: string): HTMLElement => {
  const control = document.createElement("span");
  control.className = "rc-token__remove";
  control.setAttribute("contenteditable", "false");
  control.setAttribute("role", "button");
  control.setAttribute("aria-label", removeLabel);
  control.setAttribute("title", removeLabel);
  control.setAttribute("data-token-remove", "");
  control.setAttribute("data-from", String(from));
  control.setAttribute("data-to", String(to));
  control.textContent = "×";
  return control;
};

/**
 * The token a caret sits on, looking backwards (Backspace) or forwards (Delete).
 *
 * "On" means: the caret is immediately before or after the token, or anywhere
 * inside it — which happens when someone clicks the badge, since the badge IS the
 * token's text. The returned range also swallows ONE following space, because that
 * is the separator this editor inserts with a token: removing a field then leaves
 * exactly the text that was there before it was added.
 */
const findTokenAtCaret = (
  doc: ProseMirrorNode,
  position: number,
  direction: "backward" | "forward",
  isKnownToken: (key: string) => boolean
): { from: number; to: number } | null => {
  const tokens: TextToken[] = [];
  doc.descendants((node, offset) => {
    if (node.isText && node.text) {
      tokens.push(...findTextTokens(node.text, offset));
    }
  });

  const target = tokens.find((token) => {
    if (!isKnownToken(token.key)) {
      return false;
    }
    const inside = position > token.from && position < token.to;
    const atEdge =
      direction === "backward" ? position === token.to : position === token.from;
    return inside || atEdge;
  });
  if (!target) {
    return null;
  }

  const nextCharacter = doc.textBetween(
    target.to,
    Math.min(target.to + 1, doc.content.size),
    "\n",
    " "
  );
  return { from: target.from, to: nextCharacter === " " ? target.to + 1 : target.to };
};

export const TokenChips = Extension.create<TokenChipsOptions>({
  name: "tokenChips",

  addOptions() {
    return {
      resolveLabel: () => null,
      renderRemoveLabel: (label: string) => label
    };
  },

  addProseMirrorPlugins() {
    const options = this.options;

    return [
      new Plugin({
        key: TOKEN_CHIPS_PLUGIN_KEY,

        props: {
          decorations(state) {
            const decorations: Decoration[] = [];
            const { from: selectionFrom, to: selectionTo, empty: selectionEmpty } =
              state.selection;

            state.doc.descendants((node, position) => {
              if (!node.isText || !node.text) {
                return;
              }
              for (const token of findTextTokens(node.text, position)) {
                const label = options.resolveLabel(token.key);
                // An unknown key stays as plain `{{key}}`: better a visible token
                // the backend may still understand than a blank badge.
                if (!label) {
                  continue;
                }

                // A token is ALWAYS a badge. It never falls back to its raw text —
                // not when the caret is on it, not when it is selected, not while it
                // is being formatted. The only thing that changes under an action is
                // the badge's own appearance (`--selected`), so the admin never reads
                // `{{country}}` and never wonders whether the field is still intact.
                // Deleting is handled as a whole-token delete in `handleKeyDown`.
                const isSelected =
                  !selectionEmpty &&
                  selectionFrom <= token.to &&
                  selectionTo >= token.from;

                decorations.push(
                  Decoration.inline(token.from, token.to, {
                    nodeName: "span",
                    class: isSelected ? "rc-token rc-token--selected" : "rc-token",
                    "data-token-key": token.key,
                    "data-label": label,
                    title: label
                  })
                );
                decorations.push(
                  Decoration.widget(
                    token.to,
                    () =>
                      createRemoveControl(
                        token.from,
                        token.to,
                        options.renderRemoveLabel(label)
                      ),
                    { side: 1 }
                  )
                );
              }
            });

            return DecorationSet.create(state.doc, decorations);
          },

          handleKeyDown(view, event) {
            if (event.key !== "Backspace" && event.key !== "Delete") {
              return false;
            }
            const { selection } = view.state;
            // A selection that covers the token deletes it as a range already.
            if (!selection.empty) {
              return false;
            }

            const target = findTokenAtCaret(
              view.state.doc,
              selection.from,
              event.key === "Backspace" ? "backward" : "forward",
              (key) => options.resolveLabel(key) !== null
            );
            if (!target) {
              return false;
            }

            event.preventDefault();
            // A whole-token delete, because the badge is one thing to the user: the
            // alternative is removing one `}` at a time and leaving `{{country}` on
            // screen. The separator this editor inserts after a token goes with it,
            // so removing a field leaves exactly the text that was there before.
            view.dispatch(view.state.tr.delete(target.from, target.to));
            return true;
          },

          handleDOMEvents: {
            mousedown(view, event) {
              const target = event.target;
              if (!(target instanceof HTMLElement)) {
                return false;
              }
              const control = target.closest<HTMLElement>("[data-token-remove]");
              if (!control) {
                return false;
              }

              const from = Number(control.dataset.from);
              const to = Number(control.dataset.to);
              // `preventDefault` keeps the browser from moving the caret into the
              // badge, which would leave the reader with a collapsed selection on
              // the text we are about to remove.
              event.preventDefault();
              if (!Number.isFinite(from) || !Number.isFinite(to) || to <= from) {
                return true;
              }
              view.dispatch(view.state.tr.delete(from, to));
              view.focus();
              return true;
            }
          }
        }
      })
    ];
  }
});
