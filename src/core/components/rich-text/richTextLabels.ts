// src/core/components/rich-text/richTextLabels.ts
//
// Every catalogue key the Rich Text Editor renders, as constants.
//
// Two reasons this is a module rather than string literals in the JSX:
//   1. a unit test can walk this object and assert that all three catalogues
//      (`public/i18n/{en,th,cn}.json`) resolve each key — a key-echoing `t` mock
//      cannot notice a missing or misspelled key, and the first symptom would be
//      a dotted path rendered on screen;
//   2. the keys are shared by the editor, the toolbar and the link control, so a
//      rename is one edit here instead of a search across three files.
export const RICH_TEXT_LABELS = {
  toolbar: "crud.rich_text.toolbar.aria_label",
  textStyle: "crud.rich_text.heading.label",
  paragraph: "crud.rich_text.heading.paragraph",
  heading: "crud.rich_text.heading.level",
  bold: "crud.rich_text.bold",
  italic: "crud.rich_text.italic",
  underline: "crud.rich_text.underline",
  colorTextLabel: "crud.rich_text.color.text.label",
  colorBackgroundLabel: "crud.rich_text.color.background.label",
  colorRemove: "crud.rich_text.color.remove",
  bulletList: "crud.rich_text.bullet_list",
  orderedList: "crud.rich_text.ordered_list",
  undo: "crud.rich_text.undo",
  redo: "crud.rich_text.redo",
  linkAdd: "crud.rich_text.link.add",
  linkEdit: "crud.rich_text.link.edit",
  linkRemove: "crud.rich_text.link.remove",
  linkUrlLabel: "crud.rich_text.link.url_label",
  linkUrlPlaceholder: "crud.rich_text.link.url_placeholder",
  linkInvalid: "crud.rich_text.link.invalid",
  linkApply: "crud.rich_text.link.apply",
  linkCancel: "crud.rich_text.link.cancel"
} as const;
