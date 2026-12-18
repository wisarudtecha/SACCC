// src/cms/components/message-history/send/sendEmailPermission.ts
//
// WHO MAY SEND. One constant, used by both entry points, because two copies of a permission string is
// how one screen offers an action the other refuses.
//
// The permission is the one that already guards Case Escalation (`settings.view` — the gate both
// `AppSidebar` and `SuperTopbar` apply to the `/case-escalation` entry). Sending escalation email is
// the operational half of that configuration: whoever may define the escalation rules may send one by
// hand, and nobody else sees the control at all.
//
// It is deliberately NOT `case.view_history`: reading a case's mail history is an agent's job, while
// choosing to send an escalation email out of the organisation is the configurator's decision.
//
// If the backend later publishes a dedicated permission id (e.g. `case.send_email`), this constant is
// the single line that changes.
export const SEND_EMAIL_PERMISSION = "settings.view";

/** True when the reader may send. Takes the checker so the caller's hook stays its own source. */
export const canSendEmail = (hasPermission: (permission: string) => boolean): boolean =>
  hasPermission(SEND_EMAIL_PERMISSION);
