import { useEffect, useId, useState } from "react";
import { useNavigate } from "react-router";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import useTranslation from "@modules/app/i18n/useTranslation";
import { EmailTemplatesOverview, listEmailTemplates, setMailboxOwnTemplates } from "../../services/email-template.service";

import useWorkspaceFeatures from "../../hooks/useWorkspaceFeatures";
import { UnavailableFeatureNotice } from "../UnavailableFeature";
import { workspacePath } from "@modules/workspace/domain/workspace-path";
interface Props {
  slug: string;
  mailboxId: string;
  /** Asked before leaving the sheet for the editor, when the mailbox form has unsaved changes. */
  confirmLeave: (go: () => void) => void;
}

/**
 * In an address's settings: whether it words its customer emails its own way. Turning it on only
 * opens the door: each email keeps the workspace template until this address's own is written.
 * Turning it off keeps what was written, unused. Saved at once, apart from the mailbox form.
 */
export default function MailboxOwnTemplates({ slug, mailboxId, confirmLeave }: Props) {
  const available = useWorkspaceFeatures(slug).has("email-templates");
  const { t } = useTranslation();
  const navigate = useNavigate();
  const titleId = useId();
  const [overview, setOverview] = useState<EmailTemplatesOverview | null>(null);
  const [saving, setSaving] = useState(false);
  const [askOff, setAskOff] = useState(false);

  useEffect(() => {
    listEmailTemplates(slug).then(setOverview).catch(() => setOverview(null));
  }, [slug]);

  if (!overview) return null;
  const enabled = overview.mailboxesWithOwnTemplates.includes(mailboxId);
  const written = overview.templates.filter((item) => item.mailboxes.some((m) => m.mailboxId === mailboxId));

  const set = async (next: boolean) => {
    setSaving(true);
    try {
      await setMailboxOwnTemplates(slug, mailboxId, next);
      setOverview({ ...overview, mailboxesWithOwnTemplates: next ? [...overview.mailboxesWithOwnTemplates, mailboxId] : overview.mailboxesWithOwnTemplates.filter((id) => id !== mailboxId) });
      setAskOff(false);
      return true;
    } catch (err: any) {
      if (!err?.handled) toast.error(t("emailTemplates.mailbox.saveError"));
      return false;
    } finally {
      setSaving(false);
    }
  };

  // Opening an email turns it on first: the editor writes this address's own text
  const open = (kind: string) => confirmLeave(async () => {
    if (!enabled && !(await set(true))) return;
    navigate(workspacePath(slug, `settings/email-templates/${kind}?mailbox=${encodeURIComponent(mailboxId)}`));
  });

  return (
    <section aria-labelledby={titleId} className="mb-4 rounded-lg border border-border-card px-3 py-3">
      <h3 id={titleId} className="text-xs font-body-semibold text-heading mb-2">{t("emailTemplates.mailbox.title")}</h3>
      {!available && <UnavailableFeatureNotice feature="email-templates" slug={slug} className="mb-3" />}
      <Checkbox
        checked={enabled}
        disabled={saving || !available}
        onChange={(on) => (on ? set(true) : written.length > 0 ? setAskOff(true) : set(false))}
        label={t("emailTemplates.mailbox.checkbox")}
        hint={t("emailTemplates.mailbox.hint")}
      />
      {askOff && (
        <div role="alert" className="mt-2 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2 text-xs text-body">
          <p>{t("emailTemplates.mailbox.offWarning")}</p>
          <div className="flex gap-2 mt-2">
            <Button size="xs" color="light" onClick={() => setAskOff(false)}>{t("emailTemplates.mailbox.keepOn")}</Button>
            <Button size="xs" color="danger-light" loading={saving} onClick={() => set(false)}>{t("emailTemplates.mailbox.turnOff")}</Button>
          </div>
        </div>
      )}
      {enabled && available && (
        <ul className="mt-3 divide-y divide-border-card border-t border-border-card">
          {overview.templates.map((item) => {
            const own = item.mailboxes.find((m) => m.mailboxId === mailboxId);
            const name = t(`emailTemplates.kind.${item.kind}` as any);
            return (
              <li key={item.kind} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span className="text-xs text-heading">
                  {name}
                  <span className="block text-muted">
                    {own ? t("emailTemplates.mailbox.ownIn").replace("{languages}", own.languages.map((l) => l.toUpperCase()).join(", ")) : t("emailTemplates.mailbox.usesWorkspace")}
                  </span>
                </span>
                <Button size="xs" color="light" ariaLabel={`${own ? t("emailTemplates.mailbox.editOwn") : t("emailTemplates.mailbox.writeOwn")}: ${name}`} onClick={() => open(item.kind)}>
                  {own ? t("emailTemplates.mailbox.editOwn") : t("emailTemplates.mailbox.writeOwn")}
                </Button>
              </li>
            );
          })}
        </ul>
      )}
      {!enabled && written.length > 0 && <p className="text-xs text-muted mt-2">{t("emailTemplates.mailbox.keptUnused")}</p>}
    </section>
  );
}
