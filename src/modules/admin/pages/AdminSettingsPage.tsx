import { ReactNode, useCallback } from "react";
import { useParams } from "react-router";
import useTranslation from "@modules/app/i18n/useTranslation";
import useMediaQuery from "@modules/app/hooks/useMediaQuery";
import SystemEmailPage from "@modules/settings/pages/SystemEmailPage";
import SettingsMenuLayout from "@modules/settings/components/SettingsMenuLayout";
import { MenuGroup } from "@modules/settings/components/SettingsMenuNav";
import WorkspaceCreationSettings from "../components/WorkspaceCreationSettings";
import SystemLanguageSettings from "../components/SystemLanguageSettings";
import SystemBrandingSettings from "../components/SystemBrandingSettings";
import SystemTicketSettings from "../components/SystemTicketSettings";
import SystemMatrixSettings from "../components/SystemMatrixSettings";
import SystemSafetySettings from "../components/SystemSafetySettings";
import SystemAiSettings from "../components/SystemAiSettings";
import AuditRetentionSettings from "@modules/audit-log/components/AuditRetentionSettings";
import DeletedItemsRetention from "../components/DeletedItemsRetention";
import { SYSTEM_SETTINGS_GROUPS, SYSTEM_SETTINGS_SECTIONS, SystemSettingsSectionId } from "../domain/system-settings-sections";

const BASE = "/dashboard/admin/settings";

/** The installation's settings, with the same menu and a page per section as the workspace settings. */
export default function AdminSettingsPage() {
  const { section } = useParams();
  const { t } = useTranslation();
  const wide = useMediaQuery("(min-width: 768px)");
  const sectionTitle = useCallback((id: SystemSettingsSectionId) => t(SYSTEM_SETTINGS_SECTIONS.find((s) => s.id === id)!.title), [t]);

  const groups: MenuGroup[] = SYSTEM_SETTINGS_GROUPS.map((id) => ({ id, title: t(`settingsNav.group.${id}` as any) }));

  const renderSection = (id: SystemSettingsSectionId): ReactNode => {
    switch (id) {
      case "language":
        return <SystemLanguageSettings />;
      case "branding":
        return <SystemBrandingSettings />;
      case "tickets":
        return <SystemTicketSettings />;
      case "workspace-creation":
        return <WorkspaceCreationSettings />;
      case "email-sending":
        return <SystemEmailPage embedded />;
      case "matrix":
        return <SystemMatrixSettings />;
      case "ai":
        return <SystemAiSettings />;
      case "audit-retention":
        return <AuditRetentionSettings />;
      case "deleted-items":
        return <DeletedItemsRetention />;
      case "safety":
        return <SystemSafetySettings />;
    }
  };

  return (
    <SettingsMenuLayout
      title={t("adminSettings.title")}
      subtitle={t("sidebar.administration")}
      sections={SYSTEM_SETTINGS_SECTIONS}
      groups={groups}
      sectionTitle={sectionTitle}
      requested={section}
      basePath={BASE}
      wide={wide}
      renderSection={renderSection}
      noAccess={null}
    />
  );
}
