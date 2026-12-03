import { useState } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Input from "@modules/app/modules/ui/components/Input/Input";
import useTranslation from "@modules/app/i18n/useTranslation";
import { TranslationKey } from "@modules/app/i18n/translations";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import { ImportResult, ImportSource, importWorkspace, previewWorkspaceImport } from "../services/workspace.service";
import { getPalette, isCustomPalette } from "../domain/palettes";
import {
  brandingText,
  analyticsText,
  ImportFileSection,
  ImportPreview,
  ImportResultCounter,
  ImportResultWarning,
  ImportSetting,
  formatBytes,
  alreadyPresentNotice,
  completedNotice,
  importWarnings,
  offeredSettings,
  hasCustomDomainConflict,
  previewFiles,
  previewSections,
  previewWarnings,
  PreviewWarning,
  resultNotices,
  ResultNotice,
  summarizeImportResult,
  transferPercent,
  truncateText,
} from "../domain/workspace-import";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";

interface Props {
  slug: string;
  source: ImportSource;
  onClose: () => void;
  onImported: (result: ImportResult) => void;
}

const SECTION_LABELS: Record<ImportFileSection, TranslationKey> = {
  tickets: "workspaceImport.section.tickets",
  comments: "workspaceImport.section.comments",
  users: "workspaceImport.section.users",
  categories: "workspaceImport.section.categories",
  organizations: "workspaceImport.section.organizations",
  departments: "workspaceImport.section.departments",
  projects: "workspaceImport.section.projects",
  kbArticles: "workspaceImport.section.kbArticles",
  customFields: "workspaceImport.section.customFields",
  cannedResponses: "workspaceImport.section.cannedResponses",
  mailboxes: "workspaceImport.section.mailboxes",
  emailRules: "workspaceImport.section.emailRules",
  webhooks: "workspaceImport.section.webhooks",
  attachments: "workspaceImport.section.attachments",
};

const WARNING_LABELS: Record<ImportResultWarning, TranslationKey> = {
  commentsSkipped: "workspaceImport.commentsSkipped",
  attachmentsSkipped: "workspaceImport.attachmentsSkipped",
  ticketStatusesSkipped: "workspaceImport.ticketStatusesSkipped",
};

/** Message for a failed preview or import, or null when the http layer already told the user. */
function failureMessage(e: HttpResponseError | undefined, fallback: string, tooLarge: string): string | null {
  if (e?.status === 413) return tooLarge;
  if (e?.status === 400 && e.message) return e.message;
  return e?.handled ? null : fallback;
}

const COUNTER_LABELS: Record<ImportResultCounter, TranslationKey> = {
  ticketsImported: "workspaceImport.result.ticketsImported",
  commentsImported: "workspaceImport.result.commentsImported",
  usersCreated: "workspaceImport.result.usersCreated",
  membersAdded: "workspaceImport.result.membersAdded",
  categoriesImported: "workspaceImport.result.categoriesImported",
  tagsImported: "workspaceImport.result.tagsImported",
  ticketStatusesImported: "workspaceImport.result.ticketStatusesImported",
  organizationsImported: "workspaceImport.result.organizationsImported",
  departmentsImported: "workspaceImport.result.departmentsImported",
  projectsImported: "workspaceImport.result.projectsImported",
  descriptionEditsImported: "workspaceImport.result.descriptionEditsImported",
  commentEditsImported: "workspaceImport.result.commentEditsImported",
  attachmentsImported: "workspaceImport.result.attachmentsImported",
  participantsImported: "workspaceImport.result.participantsImported",
  cannedResponsesImported: "workspaceImport.result.cannedResponsesImported",
  customFieldsImported: "workspaceImport.result.customFieldsImported",
  csatResponsesImported: "workspaceImport.result.csatResponsesImported",
  kbCategoriesImported: "workspaceImport.result.kbCategoriesImported",
  kbArticlesImported: "workspaceImport.result.kbArticlesImported",
  auditLogImported: "workspaceImport.result.auditLogImported",
  mailboxesImported: "workspaceImport.result.mailboxesImported",
  emailRulesImported: "workspaceImport.result.emailRulesImported",
  webhooksImported: "workspaceImport.result.webhooksImported",
};

const PREVIEW_WARNING_LABELS: Record<PreviewWarning, TranslationKey> = {
  mailboxesPaused: "workspaceImport.warning.mailboxesPaused",
  credentialsMissing: "workspaceImport.warning.credentialsMissing",
};

const RESULT_NOTICE_LABELS: Record<ResultNotice, TranslationKey> = {
  mailboxesPaused: "workspaceImport.notice.mailboxesPaused",
  webhooksDisabled: "workspaceImport.notice.webhooksDisabled",
  customDomainUnverified: "workspaceImport.notice.customDomainUnverified",
  customDomainSkipped: "workspaceImport.notice.customDomainSkipped",
  credentialsMissing: "workspaceImport.notice.credentialsMissing",
  emailSenderNotApplied: "workspaceImport.notice.emailSenderNotApplied",
  apiKeysNotMigrated: "workspaceImport.notice.apiKeysNotMigrated",
};

const SETTING_LABELS: Record<ImportSetting, { overwrite: TranslationKey; applied: TranslationKey }> = {
  palette: { overwrite: "workspaceImport.overwrite.palette", applied: "workspaceImport.applied.palette" },
  sla: { overwrite: "workspaceImport.overwrite.sla", applied: "workspaceImport.applied.sla" },
  description: { overwrite: "workspaceImport.overwrite.description", applied: "workspaceImport.applied.description" },
  branding: { overwrite: "workspaceImport.overwrite.branding", applied: "workspaceImport.applied.branding" },
  name: { overwrite: "workspaceImport.overwrite.name", applied: "workspaceImport.applied.name" },
  emailSender: { overwrite: "workspaceImport.overwrite.emailSender", applied: "workspaceImport.applied.emailSender" },
  customDomain: { overwrite: "workspaceImport.overwrite.customDomain", applied: "workspaceImport.applied.customDomain" },
  analytics: { overwrite: "workspaceImport.overwrite.analytics", applied: "workspaceImport.applied.analytics" },
  ticketReference: { overwrite: "workspaceImport.overwrite.ticketReference", applied: "workspaceImport.applied.ticketReference" },
  emailTemplates: { overwrite: "workspaceImport.overwrite.emailTemplates", applied: "workspaceImport.applied.emailTemplates" },
};

export default function WorkspaceImportSheet({ slug, source, onClose, onImported }: Props) {
  const { t, lang } = useTranslation();
  const [password, setPassword] = useState("");
  const [previewing, setPreviewing] = useState(false);
  const [previewError, setPreviewError] = useState<string | null>(null);
  const [preview, setPreview] = useState<ImportPreview | null>(null);
  const offered = offeredSettings(preview?.settings);
  const [selected, setSelected] = useState<Set<ImportSetting>>(new Set());
  // Off by default: tickets already here are left alone unless asked to complete them
  const [completeExisting, setCompleteExisting] = useState(false);
  const [importing, setImporting] = useState(false);
  const [result, setResult] = useState<ImportResult | null>(null);
  // Upload percentage of the running request; null when unknown or nothing is uploading
  const [uploaded, setUploaded] = useState<number | null>(null);
  const sourceLabel = source.kind === "url" ? source.url : source.file.name;
  // Only a file goes up with the request (twice: preview, then import); a URL is fetched by the server
  const trackUpload = source.kind === "file"
    ? (loaded: number, total: number | undefined) => setUploaded(transferPercent(loaded, total))
    : undefined;
  // Shown while the file is still going up; once it is all sent the server is working on it
  const uploadLabel = (label: string) =>
    uploaded !== null && uploaded < 100 ? t("workspaceImport.uploadProgress").replace("{percent}", String(uploaded)) : label;

  const handlePreview = async () => {
    setPreviewing(true);
    setPreviewError(null);
    setUploaded(null);
    try {
      setPreview(await previewWorkspaceImport(slug, source, password, trackUpload));
    } catch (err) {
      setPreviewError(failureMessage(err as HttpResponseError, t("workspaceImport.previewError"), t("workspaceImport.tooLarge")));
    } finally {
      setPreviewing(false);
      setUploaded(null);
    }
  };

  const toggle = (key: ImportSetting) => {
    const next = new Set(selected);
    if (next.has(key)) next.delete(key);
    else next.add(key);
    setSelected(next);
  };

  const handleImport = async () => {
    setImporting(true);
    setUploaded(null);
    try {
      const res = await importWorkspace(slug, source, password, [...selected], trackUpload, completeExisting);
      setResult(res);
      onImported(res);
    } catch (err) {
      const message = failureMessage(err as HttpResponseError, t("workspaceSettings.importError"), t("workspaceImport.tooLarge"));
      if (message) toast.error(message);
    } finally {
      setImporting(false);
      setUploaded(null);
    }
  };

  const renderPreview = (key: ImportSetting) => {
    const settings = preview?.settings;
    if (!settings) return null;
    if (key === "palette" && settings.palette) {
      const def = getPalette(settings.palette);
      const label = isCustomPalette(settings.palette) ? def.swatch : def.label[lang === "es" ? "es" : "en"];
      return (
        <span className="flex items-center gap-1.5">
          <span className="inline-block w-3 h-3 rounded-full border border-border-row" style={{ backgroundColor: def.swatch }} />
          {label}
        </span>
      );
    }
    if (key === "sla") return t("workspaceImport.preview.sla");
    if (key === "description" && settings.description) return `“${truncateText(settings.description, 120)}”`;
    if (key === "branding") {
      return brandingText(settings.branding, {
        logo: t("workspaceImport.preview.logo"),
        icon: t("workspaceImport.preview.icon"),
      }) || null;
    }
    if (key === "name" && settings.name) return `“${truncateText(settings.name, 120)}”`;
    if (key === "emailSender" && settings.emailSender?.fromAddress) {
      const credentials = t(settings.emailSender.hasCredentials
        ? "workspaceImport.preview.credentialsIncluded"
        : "workspaceImport.preview.passwordAgain");
      return `${settings.emailSender.fromAddress} · ${credentials}`;
    }
    if (key === "analytics" && settings.analytics) {
      return analyticsText(settings.analytics, {
        off: t("workspaceImport.preview.analyticsOff"),
        site: t("workspaceImport.preview.analyticsSite"),
        shared: t("workspaceImport.preview.analyticsShared"),
        notShared: t("workspaceImport.preview.analyticsNotShared"),
      });
    }
    if (key === "ticketReference" && settings.ticketReference) {
      const style = t(settings.ticketReference.style === "random" ? "ticketReference.random" : "ticketReference.sequential");
      return `${settings.ticketReference.prefix} · ${style}`;
    }
    if (key === "emailTemplates" && settings.emailTemplates) {
      const { emails, addresses, footer } = settings.emailTemplates;
      return [
        emails > 0 && t("workspaceImport.preview.templateEmails").replace("{n}", String(emails)),
        addresses > 0 && t("workspaceImport.preview.templateAddresses").replace("{n}", String(addresses)),
        footer && t("workspaceImport.preview.templateFooter"),
      ].filter(Boolean).join(" · ") || null;
    }
    if (key === "customDomain" && settings.customDomain) {
      return `${settings.customDomain} · ${t("workspaceImport.preview.verifyAgain")}`;
    }
    return null;
  };

  if (result) {
    const counters = summarizeImportResult(result);
    const applied = result.settingsApplied ?? [];
    const alreadyPresent = alreadyPresentNotice(result);
    const completed = completedNotice(result);
    return (
      <Sheet closeLabel={t("common.close")} onClose={onClose} size="sm">
        <h3 className="text-base font-body-bold text-heading mb-3">{t("workspaceSettings.importSuccess")}</h3>
        {counters.length === 0 ? (
          <p className="text-sm text-muted">{t("workspaceImport.nothingImported")}</p>
        ) : (
          <ul className="space-y-1 text-sm">
            {counters.map(({ counter, count }) => (
              <li key={counter} className="flex justify-between">
                <span className="text-muted">{t(COUNTER_LABELS[counter])}</span>
                <span className="text-body font-body-medium">{count}</span>
              </li>
            ))}
          </ul>
        )}
        <p className="text-xs text-subtle font-body-medium mt-4 mb-1">{t("workspaceImport.settingsTitle")}</p>
        <p className="text-sm text-body">
          {applied.length ? applied.map((key) => t(SETTING_LABELS[key].applied)).join(", ") : t("workspaceImport.noSettingsApplied")}
        </p>
        {completed && (
          <p className="mt-4 text-sm text-muted">
            {t("workspaceImport.completed").replace("{count}", String(completed.tickets))}
          </p>
        )}
        {alreadyPresent && (
          <p className="mt-4 text-sm text-muted">
            {t(alreadyPresent.attachments > 0 ? "workspaceImport.alreadyPresentWithAttachments" : "workspaceImport.alreadyPresent")
              .replace("{count}", String(alreadyPresent.tickets))
              .replace("{attachments}", String(alreadyPresent.attachments))}
          </p>
        )}
        {importWarnings(result).map(({ warning, count }) => (
          <p key={warning} className="mt-4 text-sm text-amber-800 dark:text-amber-300">
            {t(WARNING_LABELS[warning]).replace("{count}", String(count))}
          </p>
        ))}
        {resultNotices(result, [...selected]).map((notice) => (
          <p
            key={notice}
            className={notice === "apiKeysNotMigrated" ? "mt-4 text-sm text-muted" : "mt-4 text-sm text-amber-800 dark:text-amber-300"}
          >
            {t(RESULT_NOTICE_LABELS[notice]).replace("{reason}", result.customDomainSkipped ?? "")}
          </p>
        ))}
        <div className="flex justify-end mt-6">
          <Button size="sm" color="primary" onClick={onClose}>{t("workspaceImport.close")}</Button>
        </div>
      </Sheet>
    );
  }

  if (!preview) {
    return (
      <Sheet closeLabel={t("common.close")} onClose={previewing ? () => {} : onClose} size="sm">
        <h3 className="text-base font-body-bold text-heading mb-1">{t("workspaceImport.confirmTitle")}</h3>
        <p className="text-sm text-muted mb-4 break-all">{sourceLabel}</p>
        <form onSubmit={(e) => { e.preventDefault(); void handlePreview(); }}>
          <FormInput label={t("workspaceImport.password")} className="!mb-0">
            <Input type="password" value={password} onChange={(v) => { setPassword(v); setPreviewError(null); }} disabled={previewing} autoFocus />
            <p className="text-xs text-muted mt-1">{t("workspaceImport.passwordHint")}</p>
          </FormInput>
          {previewError && <p className="text-sm text-red-600 dark:text-red-400 mt-3" role="alert">{previewError}</p>}
          <div className="flex justify-end gap-2 mt-6">
            <Button size="sm" color="light" onClick={onClose} disabled={previewing}>{t("workspaceImport.cancel")}</Button>
            <Button size="sm" color="primary" type="submit" loading={previewing}>{uploadLabel(t("workspaceImport.continue"))}</Button>
          </div>
        </form>
      </Sheet>
    );
  }

  const sections = previewSections(preview);
  const files = previewFiles(preview);
  const warnings = previewWarnings(preview);

  return (
    <Sheet closeLabel={t("common.close")} onClose={importing ? () => {} : onClose} size="sm">
      <h3 className="text-base font-body-bold text-heading mb-1">{t("workspaceImport.confirmTitle")}</h3>
      <p className="text-sm text-muted mb-1 break-all">{sourceLabel}</p>
      <p className="text-sm text-muted mb-4">{t("workspaceImport.confirmFile")}</p>

      {sections.length === 0 ? (
          <p className="text-sm text-muted mb-4">{t("workspaceImport.fileEmpty")}</p>
        ) : (
          <ul className="space-y-1 text-sm mb-4">
            {sections.map(({ section, count }) => (
              <li key={section} className="flex justify-between">
                <span className="text-muted">{t(SECTION_LABELS[section])}</span>
                <span className="text-body font-body-medium">{count}</span>
              </li>
            ))}
          </ul>
        )}
      {files && (
        <p className="text-sm text-muted mb-4">
          {t("workspaceImport.files").replace("{count}", String(files.files)).replace("{size}", formatBytes(files.bytes))}
        </p>
      )}
      {typeof preview.credentialsIncluded === "boolean" && (
        <p className="text-sm text-muted mb-4">
          {t(preview.credentialsIncluded ? "workspaceImport.credentialsIncluded" : "workspaceImport.credentialsNotIncluded")}
        </p>
      )}
      {warnings.map((warning) => (
        <p
          key={warning}
          role={warning === "mailboxesPaused" ? "alert" : undefined}
          className={warning === "mailboxesPaused"
            ? "text-sm font-body-medium text-amber-900 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/30 border border-amber-300 dark:border-amber-700 rounded px-3 py-2 mb-4"
            : "text-sm text-amber-800 dark:text-amber-300 mb-4"}
        >
          {t(PREVIEW_WARNING_LABELS[warning])}
        </p>
      ))}

      <p className="text-xs text-subtle font-body-medium mb-1">{t("workspaceImport.settingsTitle")}</p>
      {offered.length === 0 ? (
        <p className="text-sm text-muted">{t("workspaceImport.noSettingsInFile")}</p>
      ) : (
        <>
          <p className="text-xs text-muted mb-2">{t("workspaceImport.settingsHint")}</p>
          <div className="space-y-2">
            {offered.map((key) => {
              const detail = renderPreview(key);
              return (
                <Checkbox
                  key={key}
                  checked={selected.has(key)}
                  onChange={() => toggle(key)}
                  disabled={importing}
                  label={t(SETTING_LABELS[key].overwrite)}
                  hint={detail || undefined}
                >
                  {key === "customDomain" && hasCustomDomainConflict(preview?.settings) && (
                    <span className="block text-xs text-yellow-700 dark:text-yellow-400 break-words">{t("workspaceImport.preview.customDomainConflict")}</span>
                  )}
                </Checkbox>
              );
            })}
          </div>
        </>
      )}

      <Checkbox
        className="mt-4"
        checked={completeExisting}
        onChange={setCompleteExisting}
        disabled={importing}
        label={t("workspaceImport.completeExisting")}
        hint={t("workspaceImport.completeExistingHint")}
      />

      <div className="flex justify-end gap-2 mt-6">
        <Button size="sm" color="light" onClick={onClose} disabled={importing}>{t("workspaceImport.cancel")}</Button>
        <Button size="sm" color="primary" onClick={handleImport} loading={importing}>
          {importing ? uploadLabel(t("workspaceSettings.importing")) : t("workspaceImport.confirm")}
        </Button>
      </div>
    </Sheet>
  );
}
