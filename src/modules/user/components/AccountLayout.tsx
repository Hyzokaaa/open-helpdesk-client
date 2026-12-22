import { useEffect, useRef, useState } from "react";
import { Outlet, useLocation, useNavigate } from "react-router";
import useTranslation from "@modules/app/i18n/useTranslation";
import useExtensions from "@modules/app/extensions/useExtensions";
import useUser from "@modules/user/hooks/useUser";
import { useLeaveGuard } from "@modules/app/hooks/useUnsavedChanges";
import SettingsMenuNav, { MenuGroup } from "@modules/settings/components/SettingsMenuNav";
import { MenuSection } from "@modules/settings/domain/settings-menu";
import SettingsMenuSearch from "@modules/settings/components/SettingsMenuSearch";
import useMediaQuery from "@modules/app/hooks/useMediaQuery";
import { revealField } from "@modules/settings/components/reveal-field";
import { ACCOUNT_PAGES } from "../domain/account-pages";
import useVisibleNavItems from "@modules/app/extensions/useVisibleNavItems";


/**
 * "My account": the person's own pages (profile, security, preferences, notifications, deleted
 * workspaces and those an extension adds, such as billing) under one entry of the sidebar, with a
 * menu of their own as the workspace settings have. Each page keeps its address.
 */
export default function AccountLayout() {
  const { t } = useTranslation();
  const { user } = useUser();
  const { extraSettingsNav } = useExtensions();
  const location = useLocation();
  const navigate = useNavigate();
  const confirmLeave = useLeaveGuard();
  const extraNav = useVisibleNavItems(extraSettingsNav);

  const pages = [
    ...ACCOUNT_PAGES.map((p) => ({ path: p.id, label: t(p.title), group: p.group })),
    // Pages an extension adds (billing in the cloud) sit with the person's own ones, or in a group of their own
    ...extraNav.map((item) => ({ path: item.path, label: t(item.label as any), group: item.group ?? "me" })),
  ];
  const extensionGroups = [...new Set(extraNav.flatMap((item) => (item.group ? [item.group] : [])))];
  // The search looks through the account's own pages, fields included, and an extension's by their name
  const sections: MenuSection[] = [
    ...ACCOUNT_PAGES,
    ...extraNav.map((item) => ({ id: item.path, group: item.group ?? "me", keywords: [t(item.label as any)], fields: [] })),
  ];
  const rootRef = useRef<HTMLDivElement>(null);
  // Beside the menu it heads the page; narrow, under the title. Only one, so "/" has one place to go
  const wide = useMediaQuery("(min-width: 1024px)");
  // The field to bring into view: chosen in the search, or in the address (…/preferences#account-theme)
  const [target, setTarget] = useState<{ field: string } | null>(() => (location.hash.length > 1 ? { field: decodeURIComponent(location.hash.slice(1)) } : null));
  useEffect(() => {
    if (!target || !rootRef.current) return;
    return revealField(rootRef.current, target.field);
  }, [target, location.pathname]);
  const choose = (id: string, field?: string) => confirmLeave(() => {
    setTarget(field ? { field } : null);
    navigate(field ? `${id}#${field}` : id);
  });
  const groups: MenuGroup[] = [
    { id: "me" },
    ...extensionGroups.map((id) => ({ id, title: t(id as any) })),
    { id: "workspaces", title: t("sidebar.workspaces") },
  ];
  const current = pages.find((p) => location.pathname === p.path || location.pathname.startsWith(p.path + "/"))?.path ?? null;
  // Read from every page, visible or not yet known: the width does not change while the menu asks who sees what
  const at = (path: string) => location.pathname === path || location.pathname.startsWith(path + "/");
  const fullWidth = !!(ACCOUNT_PAGES.find((p) => at(p.id))?.fullWidth || extraSettingsNav.find((item) => at(item.path))?.fullWidth);
  const fullName = user ? `${user.firstName} ${user.lastName}`.trim() : "";

  return (
    <div ref={rootRef} className="w-full grid grid-cols-1 lg:grid-cols-[232px_minmax(0,1fr)] gap-x-8 gap-y-5">
      <div className="lg:row-span-2">
        <div className="mb-4 px-2.5">
          <h1 className="text-lg font-body-bold text-heading">{t("nav.myAccount")}</h1>
          {fullName && <p className="text-xs text-muted mt-0.5">{fullName}</p>}
        </div>
        {!wide && (
          <div className="mb-4">
            <SettingsMenuSearch sections={sections} title={(id) => pages.find((p) => p.path === id)?.label ?? id} onSelect={choose} large />
          </div>
        )}
        <SettingsMenuNav
          sections={sections}
          groups={groups}
          current={current}
          title={(id) => pages.find((p) => p.path === id)?.label ?? id}
          hrefFor={(id) => id}
          onSelect={(id) => confirmLeave(() => navigate(id))}
          variant="menu"
        />
      </div>
      {/* Pages with tables take the whole width; the forms keep a readable column */}
      <div className={fullWidth ? "min-w-0" : "min-w-0 max-w-3xl"}>
        {wide && (
          <div className="max-w-md mb-5">
            <SettingsMenuSearch sections={sections} title={(id) => pages.find((p) => p.path === id)?.label ?? id} onSelect={choose} />
          </div>
        )}
        <Outlet />
      </div>
    </div>
  );
}
