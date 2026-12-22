import { ReactNode } from "react";
import { Link, useLocation, useSearchParams } from "react-router";
import clsx from "clsx";
import Card from "@modules/app/modules/ui/components/Card/Card";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import useTranslation from "@modules/app/i18n/useTranslation";
import { tabForKey } from "@modules/shared/domain/tab-keys";

/** Where a link to a person page came from, so its back link returns there (`<Link state={...}>`). */
export interface PersonBackState {
  backTo: string;
  backLabel: string;
}

export interface PersonTab {
  id: string;
  label: string;
  content: ReactNode;
}

interface Props {
  /** Where "‹ back" goes: the list, by its address, so a deep link has a way out too. */
  backTo: string;
  backLabel: string;
  /** Who it is (PersonHeader); null while loading, a skeleton instead. */
  identity: ReactNode | null;
  /** Read-only facts under who it is. */
  facts?: { label: string; value: ReactNode }[];
  /** What can be done to the person as a whole (suspend, remove…), at the foot of the summary. */
  actions?: ReactNode;
  /** A notice over the tabs (deactivated…). */
  banner?: ReactNode;
  tabs: PersonTab[];
  /** The person could not be loaded: a way back instead of an endless spinner. */
  failed?: boolean;
  /** What the page is about when it is not a person (a team…): what "not found" says and its icon. */
  notFound?: { title: string; hint: string; icon: React.ComponentProps<typeof EmptyState>["icon"] };
}

/**
 * A person's page as an admin edits it, as admin consoles lay it out: a summary on the left (who,
 * facts, the actions on the whole person) and what can be changed in tabs on the right, one column
 * each. The open tab is in the address (`?tab=`), so a link or a reload keeps it.
 */
export default function PersonPageLayout({ backTo: listPath, backLabel: listLabel, identity, facts, actions, banner, tabs, failed, notFound }: Props) {
  const { t } = useTranslation();
  const location = useLocation();
  // Opened from another page (an installation admin's user page…): back goes there, not to the list
  const from = location.state as Partial<PersonBackState> | null;
  const backTo = from?.backTo ?? listPath;
  const backLabel = from?.backLabel ?? listLabel;
  const [params, setParams] = useSearchParams();
  const ids = tabs.map((tab) => tab.id);
  const current = ids.includes(params.get("tab") ?? "") ? params.get("tab")! : ids[0];
  const select = (id: string) => setParams((p) => { const next = new URLSearchParams(p); if (id === ids[0]) next.delete("tab"); else next.set("tab", id); return next; }, { replace: true, state: location.state });

  const back = (
    <Link
      to={backTo}
      className="inline-flex items-center gap-1.5 min-h-9 -ml-2 px-2 mb-3 rounded-lg text-sm font-body-medium text-secondary-text hover:bg-surface-hover hover:text-heading focus-visible:outline-2 focus-visible:outline-primary"
    >
      <svg aria-hidden="true" viewBox="0 0 16 16" className="size-4" fill="none" stroke="currentColor" strokeWidth="1.75" strokeLinecap="round" strokeLinejoin="round"><path d="M10 3.5 5.5 8l4.5 4.5" /></svg>
      {backLabel}
    </Link>
  );

  if (failed) {
    return (
      <div className="w-full">
        {back}
        <EmptyState icon={notFound?.icon ?? "members"} title={notFound?.title ?? t("person.notFound")} description={notFound?.hint ?? t("person.notFoundHint")} />
      </div>
    );
  }

  if (!identity) {
    return (
      <div className="w-full" aria-busy="true">
        {back}
        <div className="grid grid-cols-1 lg:grid-cols-[18rem_minmax(0,1fr)] gap-6 items-start animate-pulse">
          <Card className="p-5 space-y-4">
            <div className="flex items-center gap-3"><div className="size-12 rounded-full bg-surface-hover" /><div className="space-y-2 flex-1"><div className="h-4 rounded bg-surface-hover" /><div className="h-3 w-2/3 rounded bg-surface-hover" /></div></div>
            <div className="h-24 rounded bg-surface-hover" />
          </Card>
          <div className="space-y-4">
            <div className="h-9 w-80 rounded bg-surface-hover" />
            <Card className="p-5"><div className="h-32 rounded bg-surface-hover" /></Card>
          </div>
        </div>
      </div>
    );
  }

  const onKeyDown = (e: React.KeyboardEvent) => {
    const next = tabForKey(e.key, ids, current);
    if (!next) return;
    e.preventDefault();
    select(next);
    document.getElementById(`person-tab-${next}`)?.focus();
  };

  return (
    <div className="w-full">
      {back}
      <div className="grid grid-cols-1 lg:grid-cols-[18rem_minmax(0,1fr)] gap-6 items-start">
        <aside className="lg:sticky lg:top-4">
          <Card className="p-5">
            {identity}
            {facts && facts.length > 0 && (
              <dl className="grid grid-cols-2 lg:grid-cols-1 gap-x-4 gap-y-3 mt-5 pt-4 border-t border-border-row">
                {facts.map((item) => (
                  <div key={item.label} className="min-w-0">
                    <dt className="text-xs text-subtle">{item.label}</dt>
                    <dd className="text-sm text-heading mt-0.5 break-words">{item.value}</dd>
                  </div>
                ))}
              </dl>
            )}
            {actions && <div className="flex flex-wrap items-center gap-2 mt-5 pt-4 border-t border-border-row">{actions}</div>}
          </Card>
        </aside>

        <div className="min-w-0">
          {banner}
          <div role="tablist" aria-label={t("person.sectionsLabel")} className="flex gap-x-1 overflow-x-auto overflow-y-hidden [scrollbar-width:none] border-b border-border-card mb-4">
            {tabs.map((tab) => (
              <button
                key={tab.id}
                type="button"
                role="tab"
                id={`person-tab-${tab.id}`}
                aria-selected={tab.id === current}
                aria-controls={`person-panel-${tab.id}`}
                tabIndex={tab.id === current ? 0 : -1}
                onKeyDown={onKeyDown}
                onClick={() => select(tab.id)}
                className={clsx(
                  "whitespace-nowrap px-3 pt-1 pb-2 text-sm -mb-px border-b-2 cursor-pointer transition-colors rounded-t outline-none focus-visible:ring-2 focus-visible:ring-primary",
                  tab.id === current ? "border-primary text-heading font-body-semibold" : "border-transparent text-muted hover:text-body",
                )}
              >
                {tab.label}
              </button>
            ))}
          </div>
          {tabs.filter((tab) => tab.id === current).map((tab) => (
            <div key={tab.id} role="tabpanel" id={`person-panel-${tab.id}`} aria-labelledby={`person-tab-${tab.id}`} className="space-y-4">
              {tab.content}
            </div>
          ))}
        </div>
      </div>
    </div>
  );
}
