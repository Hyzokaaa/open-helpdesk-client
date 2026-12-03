import { useState } from "react";
import clsx from "clsx";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { EmailTemplatePreview } from "../../services/email-template.service";

interface Props {
  preview: EmailTemplatePreview | null;
  loading: boolean;
  failed: boolean;
  from: string;
}

/**
 * The email the customer gets, drawn by the server with an example ticket: the same code that
 * sends it. It runs in a sandboxed frame with no scripts, at a desktop or a phone width.
 */
export default function TemplatePreview({ preview, loading, failed, from }: Props) {
  const { t } = useTranslation();
  const [width, setWidth] = useState<"desktop" | "mobile">("desktop");

  return (
    <section aria-labelledby="template-preview-title" className="rounded-xl border border-border-card bg-surface p-4 min-w-0">
      <div className="flex flex-wrap items-center justify-between gap-2 mb-3">
        <h3 id="template-preview-title" className="text-sm font-body-semibold text-heading flex items-center gap-2">
          {t("emailTemplates.preview.title")}
          {loading && <Spinner width={14} />}
        </h3>
        <div role="group" aria-label={t("emailTemplates.preview.width")} className="inline-flex rounded-lg border border-border-card overflow-hidden text-xs">
          {(["desktop", "mobile"] as const).map((w) => (
            <button
              key={w}
              type="button"
              aria-pressed={width === w}
              onClick={() => setWidth(w)}
              className={clsx("px-3 py-1 cursor-pointer", width === w ? "bg-primary-700 text-white font-body-semibold" : "text-muted hover:bg-surface-hover")}
            >
              {t(`emailTemplates.preview.${w}` as any)}
            </button>
          ))}
        </div>
      </div>

      {failed && !preview ? (
        <p role="alert" className="text-xs text-red-600">{t("emailTemplates.preview.error")}</p>
      ) : !preview ? (
        <div className="flex justify-center py-10"><Spinner width={20} /></div>
      ) : (
        <>
          <dl className="grid grid-cols-[max-content_minmax(0,1fr)] gap-x-3 gap-y-0.5 text-xs rounded-lg bg-surface-active px-3 py-2 mb-3">
            <dt className="text-muted">{t("emailTemplates.preview.from")}</dt>
            <dd className="text-heading break-all">{from}</dd>
            <dt className="text-muted">{t("emailTemplates.preview.subject")}</dt>
            <dd className="text-heading font-body-semibold break-words">{preview.subject}</dd>
          </dl>
          <div className="rounded-lg bg-[#F3F4F6] overflow-hidden flex justify-center">
            <iframe
              title={t("emailTemplates.preview.frameTitle")}
              sandbox=""
              srcDoc={preview.html}
              className="block border-0 bg-[#F3F4F6] transition-[width] duration-200"
              style={{ width: width === "mobile" ? 375 : "100%", height: 720, maxWidth: "100%" }}
            />
          </div>
          {failed && <p role="alert" className="text-xs text-red-600 mt-2">{t("emailTemplates.preview.stale")}</p>}
          <p className="text-xs text-muted mt-2">{t("emailTemplates.preview.note")}</p>
        </>
      )}
    </section>
  );
}
