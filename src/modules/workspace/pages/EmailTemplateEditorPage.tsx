import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { Link, useNavigate, useParams, useSearchParams } from "react-router";
import { toast } from "react-toastify";
import clsx from "clsx";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import useUnsavedChanges, { useLeaveGuard } from "@modules/app/hooks/useUnsavedChanges";
import { CUSTOMER_NOTICE_KINDS } from "@modules/shared/domain/customer-notices";
import {
  EmailTemplateDetail,
  EmailTemplateField,
  EmailTemplateKind,
  EmailTemplatePreview,
  EmailTemplatesOverview,
  EmailTemplateTexts,
  getEmailTemplate,
  listEmailTemplates,
  previewEmailTemplate,
  resetEmailTemplate,
  saveEmailTemplate,
  sendEmailTemplateTest,
} from "../services/email-template.service";
import { getWorkspace, WorkspaceDetail } from "../services/workspace.service";
import { listMailboxes, MailboxDto } from "../services/mailbox.service";
import { changedLanguages, draftsFrom, effectFor, isEmptyTexts, normalizeTexts, SINGLE_LINE_FIELDS, templateStatus, variableState } from "../domain/email-templates";
import { languageLabel } from "../domain/language-label";
import TemplateTextEditor, { TemplateTextEditorRef } from "../components/email-templates/TemplateTextEditor";
import VariableMenu from "../components/email-templates/VariableMenu";
import TemplatePreview from "../components/email-templates/TemplatePreview";
import { TemplateBadges } from "../components/email-templates/TemplateBadges";

import { hasFeature } from "../domain/workspace-features";
import { UnavailableFeatureNotice } from "../components/UnavailableFeature";
import { workspacePath } from "@modules/workspace/domain/workspace-path";
import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
interface Loaded {
  overview: EmailTemplatesOverview;
  detail: EmailTemplateDetail;
  workspace: WorkspaceDetail;
  mailboxes: MailboxDto[];
}

/**
 * One customer email, written for the workspace or for one of its addresses, every language at
 * once: the fields on one side, the real email on the other, and what a customer gets today.
 */
export default function EmailTemplateEditorPage() {
  const { kind: kindParam = "" } = useParams();
  const slug = useWorkspaceSlug() ?? "";
  const [searchParams] = useSearchParams();
  const mailboxId = searchParams.get("mailbox");
  const navigate = useNavigate();
  const confirmLeave = useLeaveGuard();
  const { t } = useTranslation();
  const kind = (CUSTOMER_NOTICE_KINDS as readonly string[]).includes(kindParam) ? (kindParam as EmailTemplateKind) : null;

  const [loaded, setLoaded] = useState<Loaded | null>(null);
  const [loadFailed, setLoadFailed] = useState(false);
  const [drafts, setDrafts] = useState<Record<string, EmailTemplateTexts>>({});
  const [lang, setLang] = useState<string>("en");
  // Bumped when a draft is replaced from outside the editors (start from, reset), so they remount with it
  const [round, setRound] = useState(0);
  const [saving, setSaving] = useState(false);
  const [testing, setTesting] = useState(false);
  const [askReset, setAskReset] = useState(false);
  const [resetting, setResetting] = useState(false);
  const [preview, setPreview] = useState<EmailTemplatePreview | null>(null);
  const [previewLoading, setPreviewLoading] = useState(false);
  const [previewFailed, setPreviewFailed] = useState(false);
  const editors = useRef<Partial<Record<EmailTemplateField, TemplateTextEditorRef | null>>>({});

  const listPath = workspacePath(slug, `settings/email-templates`);

  const load = useCallback(() => {
    if (!kind) return;
    setLoadFailed(false);
    Promise.all([listEmailTemplates(slug), getEmailTemplate(slug, kind, mailboxId), getWorkspace(slug), listMailboxes(slug).catch(() => [] as MailboxDto[])])
      .then(([overview, detail, workspace, mailboxes]) => {
        setLoaded({ overview, detail, workspace, mailboxes });
        setDrafts(draftsFrom(detail, overview.languages));
        const preferred = workspace.defaultLanguage?.slice(0, 2).toLowerCase();
        setLang(overview.languages.includes(preferred ?? "") ? preferred! : overview.languages[0] ?? "en");
        setRound((r) => r + 1);
      })
      .catch(() => setLoadFailed(true));
  }, [slug, kind, mailboxId]);
  useEffect(load, [load]);

  const detail = loaded?.detail;
  const fields = detail?.fields ?? [];
  const changed = useMemo(() => (detail ? changedLanguages(detail, drafts) : []), [detail, drafts]);
  const dirty = changed.length > 0;
  useUnsavedChanges(dirty);

  const draft = drafts[lang] ?? {};
  const draftEmpty = isEmptyTexts(fields, draft);
  const mailbox = loaded?.mailboxes.find((m) => m.id === mailboxId) ?? null;
  const mailboxEnabled = !!mailboxId && !!loaded?.overview.mailboxesWithOwnTemplates.includes(mailboxId);

  // What a reader of this language gets today, from what is saved
  const effect = useMemo(() => {
    if (!detail || !loaded) return null;
    const saved = Object.keys(detail.saved);
    return effectFor({
      lang,
      workspaceLang: loaded.workspace.defaultLanguage,
      appLanguages: loaded.overview.languages,
      mailboxWritten: detail.workspace ? saved : null,
      mailboxEnabled,
      workspaceWritten: detail.workspace ? Object.keys(detail.workspace) : saved,
    });
  }, [detail, loaded, lang, mailboxEnabled]);
  // The texts behind it: none for the app's own
  const todayTexts = !detail || !effect || effect.source === "builtin" ? null
    : effect.source === "workspace" && detail.workspace ? detail.workspace[effect.lang] : detail.saved[effect.lang];

  // What the preview shows: the draft, or with nothing written in this language, what is sent today
  const previewTexts = useMemo<EmailTemplateTexts>(
    () => normalizeTexts(fields, draftEmpty ? todayTexts : draft),
    [fields, draftEmpty, todayTexts, draft],
  );

  // The real email, drawn again a moment after each change
  const previewKey = JSON.stringify([lang, previewTexts]);
  useEffect(() => {
    if (!kind || !loaded) return;
    let cancelled = false;
    setPreviewLoading(true);
    const timer = window.setTimeout(() => {
      previewEmailTemplate(slug, kind, { mailboxId, lang, texts: previewTexts })
        .then((p) => { if (!cancelled) { setPreview(p); setPreviewFailed(false); } })
        .catch(() => { if (!cancelled) setPreviewFailed(true); })
        .finally(() => { if (!cancelled) setPreviewLoading(false); });
    }, 350);
    return () => { cancelled = true; window.clearTimeout(timer); };
  }, [previewKey, kind, slug, mailboxId, !!loaded]);

  const variableStateOf = useCallback(
    (name: string) => (loaded && kind ? variableState(name, kind, loaded.overview.variables) : "ok" as const),
    [loaded, kind],
  );

  if (!kind) return <p className="text-sm text-muted text-center py-12">{t("emailTemplates.unknownEmail")}</p>;
  if (loadFailed) {
    return (
      <div className="max-w-xl mx-auto py-12 px-4">
        <div role="alert" className="rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 px-3 py-2.5 text-sm text-red-700 dark:text-red-300">
          <p>{t("emailTemplates.loadError")}</p>
          <Button size="xs" color="light" className="mt-2" onClick={load}>{t("emailTemplates.retry")}</Button>
        </div>
      </div>
    );
  }
  if (!loaded || !detail) return <div className="flex justify-center py-12"><Spinner width={24} /></div>;

  const { overview, workspace } = loaded;
  const languages = overview.languages;
  const kindName = t(`emailTemplates.kind.${kind}` as any);
  const savedLanguages = Object.keys(detail.saved);
  const problems = draftEmpty ? [] : preview?.problems ?? [];
  const problemsOf = (field: EmailTemplateField) => problems.filter((p) => p.field === field);
  const anyProblem = problems.length > 0;
  const status = templateStatus(languages, savedLanguages);
  if (!effect) return null;
  // The workspace has no templates of its own now: what it wrote is only read, and its emails are the app's
  const readOnly = !hasFeature(workspace.unavailableFeatures, "email-templates");

  const setField = (field: EmailTemplateField, value: string) => setDrafts((d) => ({ ...d, [lang]: { ...d[lang], [field]: value } }));
  const startFrom = (texts: EmailTemplateTexts | null | undefined) => {
    setDrafts((d) => ({ ...d, [lang]: normalizeTexts(fields, texts) }));
    setRound((r) => r + 1);
  };

  const problemText = (p: { code: string; detail: string }) =>
    t(`emailTemplates.problem.${p.code}` as any).replace("{detail}", p.detail);

  const save = async () => {
    if (!dirty || anyProblem) return;
    setSaving(true);
    try {
      const next = await saveEmailTemplate(slug, kind, mailboxId, Object.fromEntries(changed.map((l) => [l, normalizeTexts(fields, drafts[l])])));
      setLoaded({ ...loaded, detail: next, overview: { ...overview, templates: overview.templates.map((i) => i.kind === kind && !mailboxId ? { ...i, languages: Object.keys(next.saved).sort() } : i) } });
      setDrafts(draftsFrom(next, languages));
      setRound((r) => r + 1);
      toast.success(t("emailTemplates.saved"));
    } catch (err: any) {
      if (!err?.handled) toast.error(err?.code === "invalid-template" ? t("emailTemplates.saveInvalid") : t("emailTemplates.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const sendTest = async () => {
    setTesting(true);
    try {
      const result = await sendEmailTemplateTest(slug, kind, { mailboxId, lang, texts: previewTexts });
      if (result.sent) toast.success(t("emailTemplates.testSent").replace("{email}", result.to));
      else toast.warning(t("emailTemplates.testNotSent"));
    } catch (err: any) {
      // The server that sends it refused it: show its answer after ours
      if (!err?.handled) toast.error(err?.code === "test-send-failed" && err.message ? `${t("emailTemplates.testError")} ${err.message}` : t("emailTemplates.testError"));
    } finally {
      setTesting(false);
    }
  };

  const reset = async (which: "this" | "all") => {
    setResetting(true);
    try {
      const next = await resetEmailTemplate(slug, kind, mailboxId, which === "all" ? undefined : [lang]);
      setLoaded({ ...loaded, detail: next });
      setDrafts(draftsFrom(next, languages));
      setRound((r) => r + 1);
      setAskReset(false);
      toast.success(t("emailTemplates.resetDone"));
    } catch (err: any) {
      if (!err?.handled) toast.error(t("emailTemplates.resetError"));
    } finally {
      setResetting(false);
    }
  };

  const goTo = (path: string) => confirmLeave(() => navigate(path));
  const followLink = (e: React.MouseEvent, path: string) => {
    if (e.metaKey || e.ctrlKey || e.shiftKey || e.button !== 0) return;
    e.preventDefault();
    goTo(path);
  };
  const scopePath = (id: string | null) => `${listPath}/${kind}${id ? `?mailbox=${encodeURIComponent(id)}` : ""}`;
  const scopes = overview.mailboxesWithOwnTemplates.filter((id) => loaded.mailboxes.some((m) => m.id === id));
  const sourceName = (source: string) => t(`emailTemplates.source.${source}` as any);

  return (
    <div className="max-w-7xl mx-auto px-4 sm:px-6 py-6">
      <nav aria-label={t("emailTemplates.breadcrumb")} className="text-xs text-muted mb-2 flex flex-wrap gap-1.5">
        <Link to={listPath} onClick={(e) => followLink(e, listPath)} className="text-primary hover:underline">{t("emailTemplates.title")}</Link>
        <span aria-hidden="true">/</span>
        <span aria-current="page">{kindName}</span>
      </nav>
      <div className="flex flex-wrap items-start justify-between gap-3 mb-4">
        <div className="min-w-0">
          <h1 className="text-lg font-body-bold text-heading">{kindName}</h1>
          <p className="text-sm text-muted">{t(`emailTemplates.kindHint.${kind}` as any)}</p>
        </div>
        <div className="flex flex-wrap gap-2"><TemplateBadges status={status} /></div>
      </div>

      {readOnly && (
        <div className="mb-4">
          <UnavailableFeatureNotice feature="email-templates" slug={slug} />
          <p className="text-xs text-muted mt-4">{t("feature.kept")} {t("emailTemplates.defaultsMeanwhile")}</p>
        </div>
      )}

      {/* Whose text and which language */}
      <div className="flex flex-wrap items-center gap-x-5 gap-y-2 rounded-xl border border-border-card bg-surface px-3 py-2.5 mb-3">
        {scopes.length > 0 && (
          <div role="group" aria-labelledby="template-scope-label" className="flex flex-wrap items-center gap-1.5 min-w-0">
            <span id="template-scope-label" className="text-xs font-body-semibold text-heading">{t("emailTemplates.scope")}</span>
            {[null, ...scopes].map((id) => (
              <button
                key={id ?? "workspace"}
                type="button"
                aria-pressed={id === mailboxId}
                onClick={() => id !== mailboxId && goTo(scopePath(id))}
                className={clsx("rounded-full border px-2.5 py-0.5 text-xs cursor-pointer break-all text-left",
                  id === mailboxId ? "bg-primary-700 border-primary-700 text-white font-body-semibold" : "border-border-card bg-surface text-body hover:bg-surface-hover")}
              >
                {id ? loaded.mailboxes.find((m) => m.id === id)?.address : t("emailTemplates.scopeWorkspace")}
              </button>
            ))}
          </div>
        )}
        <div role="group" aria-labelledby="template-lang-label" className="flex flex-wrap items-center gap-1.5 min-w-0">
          <span id="template-lang-label" className="text-xs font-body-semibold text-heading">{t("emailTemplates.language")}</span>
          {languages.map((l) => {
            const written = savedLanguages.includes(l);
            const edited = changed.includes(l);
            return (
              <button
                key={l}
                type="button"
                aria-pressed={l === lang}
                onClick={() => setLang(l)}
                className={clsx("rounded-full border px-2.5 py-0.5 text-xs cursor-pointer inline-flex items-center gap-1.5",
                  l === lang ? "bg-primary-700 border-primary-700 text-white font-body-semibold" : "border-border-card bg-surface text-body hover:bg-surface-hover")}
              >
                {languageLabel(l)}
                {edited
                  ? <span className="text-[11px] font-body-semibold">{t("emailTemplates.langEdited")}</span>
                  : status.customized && !written && <span className={clsx("text-[11px] font-body-semibold", l !== lang && "text-amber-700 dark:text-amber-300")}>{t("emailTemplates.langNotWritten")}</span>}
              </button>
            );
          })}
        </div>
      </div>

      {/* What a customer gets today, from what is saved */}
      {!readOnly && <section aria-labelledby="template-effect-title" className="rounded-xl border border-border-card bg-surface px-3 py-2.5 mb-4 text-xs">
        <h2 id="template-effect-title" className="text-xs font-body-semibold text-heading mb-1.5">
          {t("emailTemplates.effect.title").replace("{language}", languageLabel(lang))}
        </h2>
        <ol className="flex flex-wrap gap-1.5">
          {(mailboxId ? ["mailbox", "workspace", "builtin"] : ["workspace", "builtin"]).map((source) => {
            const wins = effect.source === source;
            return (
              <li key={source} className={clsx("flex-1 basis-40 min-w-0 rounded-lg border px-2.5 py-1.5",
                wins ? "border-primary bg-primary/10 text-primary" : "border-border-card bg-surface text-muted")}>
                <b className={clsx("block font-body-semibold", wins ? "text-primary" : "text-heading")}>
                  {t(`emailTemplates.effect.card.${source}` as any)}{wins && " ✓"}
                </b>
                {wins
                  ? t("emailTemplates.effect.writtenIn").replace("{language}", effect.lang.toUpperCase())
                  : t(`emailTemplates.effect.hint.${source}` as any)}
              </li>
            );
          })}
        </ol>
        {mailboxId && !mailboxEnabled && <p className="mt-1.5 text-amber-800 dark:text-amber-300">{t("emailTemplates.effect.mailboxOff")}</p>}
      </section>}

      <div className="grid gap-4 lg:grid-cols-2 items-start">
        <section aria-labelledby="template-fields-title" className="rounded-xl border border-border-card bg-surface p-4 min-w-0">
          <h2 id="template-fields-title" className="text-sm font-body-semibold text-heading mb-3">{t("emailTemplates.fieldsTitle")}</h2>

          {draftEmpty && (
            <div className="rounded-lg border border-amber-300 bg-amber-50 dark:bg-amber-950/30 px-3 py-2.5 mb-4 text-xs text-body">
              <p>
                {t(savedLanguages.length || (mailboxId && detail.workspace && Object.keys(detail.workspace).length) ? "emailTemplates.notWritten" : "emailTemplates.notWrittenAny")
                  .replace("{language}", languageLabel(lang))
                  .replace("{source}", sourceName(effect.source))
                  .replace("{sourceLanguage}", effect.lang.toUpperCase())}
              </p>
              {!readOnly && <div className="flex flex-wrap gap-2 mt-2">
                {todayTexts && !isEmptyTexts(fields, todayTexts) && (
                  <Button size="xs" color="light" onClick={() => startFrom(todayTexts)}>{t("emailTemplates.startFromToday")}</Button>
                )}
                {!isEmptyTexts(fields, detail.builtin[lang]) && (
                  <Button size="xs" color="light" onClick={() => startFrom(detail.builtin[lang])}>
                    {t("emailTemplates.startFromBuiltin").replace("{language}", lang.toUpperCase())}
                  </Button>
                )}
              </div>}
            </div>
          )}

          {fields.map((field) => {
            const line = SINGLE_LINE_FIELDS.includes(field);
            const fieldProblems = problemsOf(field);
            const labelId = `template-field-${field}`;
            const errorId = `template-field-${field}-error`;
            const label = t(`emailTemplates.field.${field}` as any);
            return (
              <div key={field} className="mb-4">
                <div className="flex flex-wrap items-center justify-between gap-2 mb-1">
                  <span id={labelId} className="text-xs font-body-semibold text-heading">
                    {label}{field !== "subject" && field !== "body" && <span className="font-normal text-muted"> {t("emailTemplates.optional")}</span>}
                  </span>
                  {!readOnly && <VariableMenu
                    fieldLabel={label}
                    variables={overview.variables.map((v) => ({ name: v.name, state: variableStateOf(v.name) }))}
                    onPick={(name) => editors.current[field]?.insertVariable(name)}
                  />}
                </div>
                <div className={clsx(field === "subject" && "flex items-stretch gap-0")}>
                  <div className="flex-1 min-w-0">
                    <TemplateTextEditor
                      key={`${lang}-${field}-${round}`}
                      ref={(r) => { editors.current[field] = r; }}
                      readOnly={readOnly}
                      mode={line ? "line" : "rich"}
                      initialValue={draft[field] ?? ""}
                      onChange={(v) => setField(field, v)}
                      stateOf={variableStateOf}
                      labelledBy={labelId}
                      describedBy={fieldProblems.length ? errorId : `${labelId}-hint`}
                      invalid={fieldProblems.length > 0}
                      minHeight={field === "body" ? 160 : 72}
                    />
                  </div>
                  {field === "subject" && (
                    <span className="flex items-center ml-1.5 px-2 rounded-lg border border-dashed border-border-input bg-surface-active text-xs text-muted whitespace-nowrap" title={t("emailTemplates.subjectSuffixHint")}>
                      — TK-…
                    </span>
                  )}
                </div>
                {fieldProblems.length > 0 ? (
                  <ul id={errorId} role="alert" className="mt-1 text-xs text-red-600 dark:text-red-400 list-disc pl-4">
                    {fieldProblems.map((p, i) => <li key={i}>{problemText(p)}</li>)}
                  </ul>
                ) : (
                  <p id={`${labelId}-hint`} className="mt-1 text-xs text-muted">{t(`emailTemplates.fieldHint.${field}` as any)}</p>
                )}
              </div>
            );
          })}

          <details className="border-t border-border-card pt-3 text-xs text-muted">
            <summary className="cursor-pointer font-body-semibold text-heading">{t("emailTemplates.fixedParts.title")}</summary>
            <p className="mt-2">{t(`emailTemplates.fixedParts.${kind}` as any)}</p>
          </details>
        </section>

        <TemplatePreview
          preview={preview}
          loading={previewLoading}
          failed={previewFailed}
          from={mailbox ? `${workspace.name} <${mailbox.address}>` : workspace.name}
        />
      </div>

      {!readOnly && <div className="lg:sticky bottom-0 mt-4 flex flex-wrap items-center gap-2 rounded-xl border border-border-card bg-surface px-3 py-2.5 shadow-sm">
        <Button size="sm" color="danger-light" disabled={savedLanguages.length === 0} onClick={() => setAskReset(true)}>{t("emailTemplates.reset")}</Button>
        <Button size="sm" color="light" loading={testing} disabled={anyProblem} onClick={sendTest}>{t("emailTemplates.sendTest")}</Button>
        <span className="flex-1" />
        {anyProblem && <span className="text-xs text-red-600 dark:text-red-400">{t("emailTemplates.fixFirst")}</span>}
        <Button size="sm" color="light" onClick={() => goTo(listPath)}>{t("common.cancel")}</Button>
        <Button size="sm" loading={saving} disabled={!dirty || anyProblem} onClick={save}>{t("settings.save")}</Button>
      </div>}
      <p className="text-xs text-muted mt-3">
        {t("emailTemplates.auditNote")}{" "}
        <Link to={workspacePath(slug, `audit-log`)} onClick={(e) => followLink(e, workspacePath(slug, `audit-log`))} className="text-primary hover:underline">{t("emailTemplates.auditLink")} →</Link>
      </p>

      {askReset && (
        <ConfirmModal
          title={t("emailTemplates.resetTitle")}
          message={t(mailboxId ? "emailTemplates.resetMessageMailbox" : "emailTemplates.resetMessage")}
          confirmLabel={savedLanguages.length > 1 ? t("emailTemplates.resetAll") : t("emailTemplates.reset")}
          cancelLabel={t("common.cancel")}
          danger
          busy={resetting}
          onConfirm={() => reset("all")}
          onCancel={() => setAskReset(false)}
        >
          {savedLanguages.length > 1 && savedLanguages.includes(lang) && (
            <Button size="sm" color="danger-light" disabled={resetting} onClick={() => reset("this")}>
              {t("emailTemplates.resetThis").replace("{language}", languageLabel(lang))}
            </Button>
          )}
        </ConfirmModal>
      )}
    </div>
  );
}
