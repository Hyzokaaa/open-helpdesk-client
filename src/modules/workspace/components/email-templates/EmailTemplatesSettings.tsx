import { useEffect, useState } from "react";
import { Link } from "react-router";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import useTranslation from "@modules/app/i18n/useTranslation";
import { EmailTemplatesOverview, listEmailTemplates } from "../../services/email-template.service";
import { listMailboxes, MailboxDto } from "../../services/mailbox.service";
import { addressesWithOwnTexts, footerHoursMissing, mailboxesOf, templateStatus } from "../../domain/email-templates";
import EmailFooterSheet from "./EmailFooterSheet";
import { TemplateBadges } from "./TemplateBadges";
import { UnavailableFeatureNotice } from "../UnavailableFeature";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
interface Props {
  slug: string;
  /** The workspace has no templates of its own now: those it wrote are kept, to be read. Its footer is edited as always. */
  readOnly?: boolean;
}

/** Settings → Email templates: each customer email and whether the workspace wrote it, the footer and the addresses with their own texts. */
export default function EmailTemplatesSettings({ slug, readOnly = false }: Props) {
  const { t } = useTranslation();
  const [overview, setOverview] = useState<EmailTemplatesOverview | null>(null);
  const [mailboxes, setMailboxes] = useState<MailboxDto[]>([]);
  const [failed, setFailed] = useState(false);
  const [editingFooter, setEditingFooter] = useState(false);

  const load = () => {
    setFailed(false);
    Promise.all([listEmailTemplates(slug), listMailboxes(slug).catch(() => [] as MailboxDto[])])
      .then(([o, m]) => { setOverview(o); setMailboxes(m); })
      .catch(() => setFailed(true));
  };
  useEffect(load, [slug]);

  if (failed) {
    return (
      <div role="alert" className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 px-3 py-2.5 text-sm text-red-700 dark:text-red-300">
        <p>{t("emailTemplates.loadError")}</p>
        <Button size="xs" color="light" className="mt-2" onClick={load}>{t("emailTemplates.retry")}</Button>
      </div>
    );
  }
  if (!overview) return <div className="flex justify-center py-8"><Spinner width={20} /></div>;

  const editorPath = (kind: string, mailboxId?: string) =>
    workspacePath(slug, `settings/email-templates/${kind}${mailboxId ? `?mailbox=${encodeURIComponent(mailboxId)}` : ""}`);
  const addressOf = (id: string) => mailboxes.find((m) => m.id === id)?.address ?? t("emailTemplates.removedAddress");
  const kindName = (kind: string) => t(`emailTemplates.kind.${kind}` as any);
  const { footer, languages } = overview;
  const footerParts = [footer.phone, footer.website?.replace(/^https?:\/\//i, "")].filter(Boolean) as string[];
  const hoursMissing = footerHoursMissing(languages, footer.hours);
  const firstHours = languages.map((l) => footer.hours[l]).find((h) => h && h.trim());
  const addresses = addressesWithOwnTexts(overview);

  const nothingWritten = addresses.length === 0
    && overview.templates.every((item) => item.languages.length === 0 && item.mailboxes.length === 0);
  const openLabel = t(readOnly ? "emailTemplates.view" : "emailTemplates.edit");

  const footerSection = (
    <section className="rounded-xl border border-border-card bg-surface" aria-labelledby="email-templates-footer" data-setting="email-footer">
      <div className="px-4 pt-3.5 pb-2.5">
        <h3 id="email-templates-footer" className="text-sm font-body-semibold text-heading">{t("emailTemplates.footer.title")}</h3>
        <p className="text-xs text-muted mt-0.5">{t("emailTemplates.footer.hint")}</p>
      </div>
      <div className="flex flex-wrap items-center justify-between gap-3 px-4 py-3 border-t border-border-card">
        <div className="min-w-0 flex-1 basis-60 text-sm">
          {footerParts.length === 0 && !firstHours
            ? <p className="text-muted text-xs">{t("emailTemplates.footer.empty")}</p>
            : <p className="text-heading break-words">{[...footerParts, firstHours].filter(Boolean).join(" · ")}</p>}
          {hoursMissing.length > 0 && (
            <span className="inline-flex mt-1.5 text-[11px] font-body-semibold px-2 py-0.5 rounded-full border border-amber-300 bg-amber-50 text-amber-800 dark:bg-amber-950/30 dark:text-amber-300">
              {t("emailTemplates.footer.hoursMissing").replace("{languages}", hoursMissing.map((l) => l.toUpperCase()).join(", "))}
            </span>
          )}
        </div>
        <Button size="xs" color="light" onClick={() => setEditingFooter(true)}>{t("emailTemplates.footer.edit")}</Button>
      </div>
    </section>
  );

  const templateSections = (
    <>
      <section className="rounded-xl border border-border-card bg-surface" aria-labelledby="email-templates-customers" data-setting="email-template-list">
        <div className="px-4 pt-3.5 pb-2.5">
          <h3 id="email-templates-customers" className="text-sm font-body-semibold text-heading">{t("emailTemplates.customers.title")}</h3>
          <p className="text-xs text-muted mt-0.5">{t("emailTemplates.customers.hint")}</p>
        </div>
        <ul>
          {overview.templates.map((item) => {
            const status = templateStatus(languages, item.languages);
            const own = mailboxesOf(item, overview.mailboxesWithOwnTemplates);
            return (
              <li key={item.kind} className="flex flex-wrap items-center justify-between gap-x-3 gap-y-2 px-4 py-3 border-t border-border-card">
                <div className="min-w-0 flex-1 basis-60">
                  <p className="text-sm font-body-semibold text-heading">{kindName(item.kind)}</p>
                  <p className="text-xs text-muted">{t(`emailTemplates.kindHint.${item.kind}` as any)}</p>
                  {own.length > 0 && (
                    <p className="text-xs text-muted break-all">
                      {t("emailTemplates.ownTextAt").replace("{addresses}", own.map(addressOf).join(", "))}
                    </p>
                  )}
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <TemplateBadges status={status} />
                  <Link
                    to={editorPath(item.kind)}
                    aria-label={`${openLabel}: ${kindName(item.kind)}`}
                    className="text-xs font-body-semibold px-3 py-1.5 rounded-lg border-button bg-surface hover:bg-surface-hover text-heading"
                  >
                    {openLabel}
                  </Link>
                </div>
              </li>
            );
          })}
        </ul>
      </section>

      {!readOnly && footerSection}

      <section className="rounded-xl border border-border-card bg-surface" aria-labelledby="email-templates-addresses" data-setting="email-template-addresses">
        <div className="px-4 pt-3.5 pb-2.5">
          <h3 id="email-templates-addresses" className="text-sm font-body-semibold text-heading">{t("emailTemplates.addresses.title")}</h3>
          <p className="text-xs text-muted mt-0.5">{t("emailTemplates.addresses.hint")}</p>
        </div>
        {addresses.length === 0 ? (
          <p className="px-4 py-3 border-t border-border-card text-xs text-muted">{t("emailTemplates.addresses.none")}</p>
        ) : (
          <ul>
            {addresses.map((a) => (
              <li key={a.mailboxId} className="px-4 py-3 border-t border-border-card">
                <p className="text-sm font-body-semibold text-heading break-all">{addressOf(a.mailboxId)}</p>
                {a.kinds.length === 0 ? (
                  <p className="text-xs text-muted">{t("emailTemplates.addresses.nothingYet")}</p>
                ) : (
                  <p className="text-xs text-muted">
                    {t("emailTemplates.addresses.ownFor")}{" "}
                    {a.kinds.map((kind, i) => (
                      <span key={kind}>
                        {i > 0 && ", "}
                        <Link to={editorPath(kind, a.mailboxId)} className="text-primary hover:underline">{kindName(kind)}</Link>
                      </span>
                    ))}
                  </p>
                )}
              </li>
            ))}
          </ul>
        )}
      </section>

    </>
  );

  return (
    <div className="space-y-5">
      {readOnly ? (
        <>
          {/* Every workspace has its footer; only what comes after the notice is kept to be read */}
          {footerSection}
          <UnavailableFeatureNotice feature="email-templates" slug={slug} />
          {!nothingWritten && <p className="text-xs text-muted">{t("feature.kept")} {t("emailTemplates.defaultsMeanwhile")}</p>}
        </>
      ) : <p className="text-sm text-muted">{t("emailTemplates.intro")}</p>}

      {!(readOnly && nothingWritten) && templateSections}

      <p className="text-xs text-muted">
        {t("emailTemplates.auditNote")}{" "}
        <Link to={workspacePath(slug, `audit-log`)} className="text-primary hover:underline">{t("emailTemplates.auditLink")} →</Link>
      </p>

      {editingFooter && (
        <Sheet size="sm" closeLabel={t("common.close")} onClose={() => setEditingFooter(false)}>
          <EmailFooterSheet
            slug={slug}
            footer={footer}
            languages={languages}
            onSaved={(next) => { setOverview({ ...overview, footer: next }); setEditingFooter(false); }}
            onClose={() => setEditingFooter(false)}
          />
        </Sheet>
      )}
    </div>
  );
}
