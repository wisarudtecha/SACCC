// src/core/pages/Admin/MessageTemplateManagement.tsx
/**
 * @fileoverview Message Template Management (System Configuration).
 *
 * @description
 * Thin route wrapper for the Message Template CRUD screen. The list, dialogs and
 * their data fetching live in the component so this file only owns the page
 * chrome and the route-level permission gate (`settings.view`, the same family
 * as Case Result Management).
 *
 * Scope is Phase 0: reusable HTML templates only. Subject, escalation-level
 * selection, placeholder definitions and reference management belong to Email
 * Escalation Management and are not implemented here.
 */
import React from "react";
import { ProtectedRoute } from "@/core/components/auth/ProtectedRoute";
import { useTranslation } from "@/core/hooks/useTranslation";
import MessageTemplateManagementComponent from "@/core/components/admin/message-template/MessageTemplateManagement";
import PageBreadcrumb from "@/core/components/common/PageBreadCrumb";
import PageMeta from "@/core/components/common/PageMeta";

const MessageTemplateManagementPage: React.FC = () => {
  const { t } = useTranslation();

  return (
    <>
      <PageMeta
        title="Message Templates | Cloud Contact Center"
        description="Manage reusable message templates used by notifications and escalation."
      />

      <ProtectedRoute requiredPermissions={["settings.view"]}>
        <PageBreadcrumb
          pageTitle={t("navigation.super_app.topbar.more.menu.system_config.sub_menu.message_template")}
        />

        <MessageTemplateManagementComponent />
      </ProtectedRoute>
    </>
  );
};

export default MessageTemplateManagementPage;
