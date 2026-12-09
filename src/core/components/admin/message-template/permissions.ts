// src/core/components/admin/message-template/permissions.ts
//
// Route access is `settings.view` (see the page's ProtectedRoute). These two gate
// the write actions and are shared by the list, the View modal's Edit and the
// form modal's Delete, so the three surfaces cannot drift apart.
//
// Same `settings.*` family as Case Result Management.
export const MESSAGE_TEMPLATE_MANAGE_PERMISSION = "settings.update";
export const MESSAGE_TEMPLATE_DELETE_PERMISSION = "settings.delete";
