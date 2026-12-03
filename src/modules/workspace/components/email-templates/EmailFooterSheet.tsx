import { useCallback, useState } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import { useSheetCloseGuard } from "@modules/app/modules/ui/components/Sheet/sheet-close-guard";
import useTranslation from "@modules/app/i18n/useTranslation";
import { EmailFooter, updateEmailFooter } from "../../services/email-template.service";
import { languageLabel } from "../../domain/language-label";

interface Props {
  slug: string;
  footer: EmailFooter;
  languages: string[];
  onSaved: (footer: EmailFooter) => void;
  onClose: () => void;
}

const WEBSITE = /^https?:\/\/\S+$/i;

/** The contact details at the end of every customer email: one phone and website, the hours by language. */
export default function EmailFooterSheet({ slug, footer, languages, onSaved, onClose }: Props) {
  const { t } = useTranslation();
  const [phone, setPhone] = useState(footer.phone ?? "");
  const [website, setWebsite] = useState(footer.website ?? "");
  const [hours, setHours] = useState<Record<string, string>>(() => Object.fromEntries(languages.map((l) => [l, footer.hours[l] ?? ""])));
  const [saving, setSaving] = useState(false);
  const [askDiscard, setAskDiscard] = useState(false);

  const dirty = phone.trim() !== (footer.phone ?? "")
    || website.trim() !== (footer.website ?? "")
    || languages.some((l) => (hours[l] ?? "").trim() !== (footer.hours[l] ?? ""));
  const websiteInvalid = website.trim() !== "" && !WEBSITE.test(website.trim());

  // Closing with changes asks first, inside the sheet
  useSheetCloseGuard(useCallback(() => {
    if (!dirty) return false;
    setAskDiscard(true);
    return true;
  }, [dirty]));

  const save = async (e: React.FormEvent) => {
    e.preventDefault();
    if (websiteInvalid || !dirty) return;
    setSaving(true);
    try {
      const saved = await updateEmailFooter(slug, {
        phone: phone.trim() || null,
        website: website.trim() || null,
        hours: Object.fromEntries(languages.map((l) => [l, (hours[l] ?? "").trim() || null])),
      });
      toast.success(t("emailTemplates.footer.saved"));
      onSaved(saved);
    } catch (err: any) {
      if (!err?.handled) toast.error(t("emailTemplates.footer.saveError"));
    } finally {
      setSaving(false);
    }
  };

  return (
    <form onSubmit={save}>
      <h2 className="text-lg font-body-bold text-heading mb-1">{t("emailTemplates.footer.title")}</h2>
      <p className="text-sm text-muted mb-5">{t("emailTemplates.footer.sheetHint")}</p>

      <FormInput label={t("emailTemplates.footer.phone")}>
        <Input value={phone} onChange={setPhone} maxLength={200} autoComplete="off" />
      </FormInput>
      <FormInput label={t("emailTemplates.footer.website")}>
        <Input value={website} onChange={setWebsite} maxLength={200} placeholder="https://" invalid={websiteInvalid} describedBy={websiteInvalid ? "footer-website-error" : undefined} autoComplete="off" />
        {websiteInvalid && <p id="footer-website-error" className="text-xs text-red-500 mt-1">{t("emailTemplates.footer.websiteInvalid")}</p>}
      </FormInput>

      <fieldset className="mt-2">
        <legend className="text-sm font-body-semibold text-heading mb-1">{t("emailTemplates.footer.hours")}</legend>
        <p className="text-xs text-muted mb-3">{t("emailTemplates.footer.hoursHint")}</p>
        {languages.map((lang) => (
          <FormInput key={lang} label={languageLabel(lang)}>
            <Input value={hours[lang] ?? ""} onChange={(v) => setHours({ ...hours, [lang]: v })} maxLength={200} autoComplete="off" />
          </FormInput>
        ))}
      </fieldset>

      {askDiscard ? (
        <div role="alert" className="mt-6 rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2.5 text-sm text-body flex flex-wrap items-center gap-2 justify-between">
          <span>{t("emailTemplates.unsaved.question")}</span>
          <span className="flex gap-2">
            <Button size="xs" type="button" color="light" onClick={() => setAskDiscard(false)}>{t("emailTemplates.unsaved.keep")}</Button>
            <Button size="xs" type="button" color="danger" onClick={onClose}>{t("emailTemplates.unsaved.discard")}</Button>
          </span>
        </div>
      ) : (
        <div className="flex gap-2 justify-end mt-6">
          <Button size="sm" type="button" color="light" onClick={() => (dirty ? setAskDiscard(true) : onClose())}>{t("common.cancel")}</Button>
          <Button size="sm" type="submit" loading={saving} disabled={!dirty || websiteInvalid}>{t("settings.save")}</Button>
        </div>
      )}
    </form>
  );
}
