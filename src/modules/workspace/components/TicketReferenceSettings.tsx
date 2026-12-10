import { useEffect, useState } from "react";
import { Link } from "react-router";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import Toggle from "@modules/app/modules/ui/components/Toggle/Toggle";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import useTranslation from "@modules/app/i18n/useTranslation";
import useUnsavedChanges from "@modules/app/hooks/useUnsavedChanges";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import {
  TicketReferenceSettings as Settings,
  convertTicketReferences,
  countTicketReferencesToConvert,
  getTicketReference,
  updateTicketReference,
} from "../services/workspace.service";
import DeleteWorkspaceModal from "./DeleteWorkspaceModal";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Label from "@modules/app/modules/ui/components/Label/Label";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
const PREFIX_PATTERN = /^[A-Z0-9]{1,10}$/;
const SAMPLE_RANDOM_CODE = "7QX4M2K";
/** The organization reference the preview shows, like the server's sample. */
const SAMPLE_ORGANIZATION = "ABC";

interface Props {
  slug: string;
  workspaceName: string;
}

/**
 * How the workspace shows its ticket references: sequential (TK-000042) or random (TK-7QX4M2K),
 * with which prefix, and whether the organization's reference goes after it (TK-ABC-000042).
 * Each ticket keeps the reference it was created with, so a change applies
 * to new tickets only; converting the existing ones is a separate action, confirmed with the
 * workspace name, because their old references stop leading to them.
 */
export default function TicketReferenceSettings({ slug, workspaceName }: Props) {
  const { t } = useTranslation();
  const [current, setCurrent] = useState<Settings | null>(null);
  const [style, setStyle] = useState<"sequential" | "random">("sequential");
  const [prefix, setPrefix] = useState("TK");
  const [includeOrganization, setIncludeOrganization] = useState(false);
  const [saving, setSaving] = useState(false);
  // What the confirmation is for: converting with the saved format, or saving the changes and converting with them
  const [confirmingConvert, setConfirmingConvert] = useState<false | "convert" | "save-and-convert">(false);
  const [converting, setConverting] = useState(false);
  // Existing tickets the unsaved changes would give a new reference, counted by the server
  const [draftToConvert, setDraftToConvert] = useState<number | null>(null);

  const load = (s: Settings) => {
    setCurrent(s);
    setStyle(s.style === "random" ? "random" : "sequential");
    setPrefix(s.prefix);
    setIncludeOrganization(s.includeOrganization === true);
  };

  useEffect(() => {
    getTicketReference(slug).then(load).catch(() => toast.error(t("ticketReference.loadError")));
  }, [slug]);

  const isChanged = (s: Settings) =>
    style !== s.style || prefix !== s.prefix || includeOrganization !== (s.includeOrganization === true);

  useUnsavedChanges(!!current && isChanged(current));

  const draftChanged = !!current && isChanged(current);
  const draftValid = PREFIX_PATTERN.test(prefix);
  useEffect(() => {
    setDraftToConvert(null);
    if (!draftChanged || !draftValid) return;
    // Counted once the typing stops; nothing is saved
    const timer = setTimeout(() => {
      countTicketReferencesToConvert(slug, { style, prefix, includeOrganization })
        .then(setDraftToConvert)
        .catch(() => setDraftToConvert(null));
    }, 300);
    return () => clearTimeout(timer);
  }, [slug, style, prefix, includeOrganization, draftChanged, draftValid]);

  if (!current) return null;

  const changed = isChanged(current);
  const prefixValid = PREFIX_PATTERN.test(prefix);
  // Every ticket already has its reference in the saved format: converting would change nothing
  const nothingToConvert = current.toConvert === 0;
  // The random code needs the workspace secret, which only exists once random has been saved; until
  // then a fixed sample shows the shape. Either way it is ticket 42, like the sequential example.
  const savedCode = current.style === "random" ? current.example.split("-").pop() : null;
  const code = style === "sequential" ? "000042" : savedCode ?? SAMPLE_RANDOM_CODE;
  const preview = !prefixValid ? "—" : `${prefix}-${code}`;
  const organizationPreview = !prefixValid ? "—" : `${prefix}-${SAMPLE_ORGANIZATION}-${code}`;
  // With unsaved changes that would give existing tickets a new reference, they can be saved and converted at once
  const offerConvert = changed && prefixValid && !!draftToConvert;
  const saveAndConvertLabel = t("ticketReference.saveAndConvert").replace("{count}", String(draftToConvert ?? 0));
  // With the organization in the reference, the ones with no code yet give their tickets the plain form
  const withoutReference = includeOrganization && current.organizationsWithoutReference?.count ? current.organizationsWithoutReference : null;

  const save = async () => {
    setSaving(true);
    try {
      load(await updateTicketReference(slug, { style, prefix, includeOrganization }));
      toast.success(t("ticketReference.saved"));
    } catch (err) {
      const e = err as HttpResponseError;
      if (!e?.handled) toast.error(e?.message || t("ticketReference.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const convert = async (typedName: string) => {
    setConverting(true);
    try {
      if (confirmingConvert === "save-and-convert") {
        // The format and the conversion go together: if the conversion fails, nothing is saved
        const saved = await updateTicketReference(slug, { style, prefix, includeOrganization, convert: true, confirmName: typedName });
        toast.success(t("ticketReference.converted").replace("{count}", String(saved.converted ?? 0)));
        setConfirmingConvert(false);
        load(saved);
        return;
      }
      const { converted } = await convertTicketReferences(slug, typedName);
      toast.success(t("ticketReference.converted").replace("{count}", String(converted)));
      setConfirmingConvert(false);
      load(await getTicketReference(slug));
    } catch (err) {
      const e = err as HttpResponseError;
      if (!e?.handled) toast.error(e?.message || t("ticketReference.convertError"));
    } finally {
      setConverting(false);
    }
  };

  return (
    <div>
      <p className="text-xs text-muted mb-4">{t("ticketReference.intro")}</p>

      <div data-setting="ticket-reference-format">
        <div className="mb-1.5"><Label>{t("ticketReference.format")}</Label></div>
        <Toggle
          left={t("ticketReference.sequential")}
          right={t("ticketReference.random")}
          active={style === "random" ? "right" : "left"}
          onChange={(value) => setStyle(value === "right" ? "random" : "sequential")}
        />
        <p className="text-xs text-muted mt-2">
          {t(style === "random" ? "ticketReference.randomHint" : "ticketReference.sequentialHint")}
        </p>
      </div>

      <div data-setting="ticket-prefix" className="mt-5 flex flex-wrap items-start gap-x-6 gap-y-3">
        <FormInput label={t("ticketReference.prefix")} className="!mb-0 max-w-xs">
          <Input value={prefix} onChange={(v) => setPrefix(v.toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, 10))} />
          <p className={prefixValid ? "text-xs text-muted mt-1" : "text-xs text-red-600 dark:text-red-400 mt-1"}>
            {t(prefixValid ? "ticketReference.prefixHint" : "ticketReference.prefixInvalid")}
          </p>
        </FormInput>
        <FormInput label={t("ticketReference.example")} className="!mb-0 !w-auto">
          <div className="flex flex-wrap gap-2">
            <span className="inline-block font-mono text-sm font-body-semibold text-heading bg-surface-hover rounded-md px-2.5 py-1.5">{preview}</span>
            {includeOrganization && (
              <span className="inline-block font-mono text-sm font-body-semibold text-heading bg-surface-hover rounded-md px-2.5 py-1.5">{organizationPreview}</span>
            )}
          </div>
        </FormInput>
      </div>

      <div data-setting="ticket-reference-organization" className="mt-5 flex items-start justify-between gap-4">
        <div>
          <p id="ticket-reference-organization" className="text-sm font-body-semibold text-heading">{t("ticketReference.includeOrganization")}</p>
          <p id="ticket-reference-organization-desc" className="text-xs text-muted mt-1 leading-snug">
            {t("ticketReference.includeOrganizationHint").replace("{example}", organizationPreview)}
          </p>
        </div>
        <Switch
          checked={includeOrganization}
          onChange={setIncludeOrganization}
          labelledBy="ticket-reference-organization"
          describedBy="ticket-reference-organization-desc"
        />
      </div>
      {withoutReference && (
        <p data-testid="organizations-without-reference" className="rounded-md bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 mt-3">
          {t("ticketReference.organizationsWithoutReference")
            .replace("{count}", String(withoutReference.count))
            .replace("{total}", String(withoutReference.total))
            .replace("{tickets}", String(withoutReference.tickets))
            .replace("{example}", preview)}{" "}
          <Link to={workspacePath(slug, `organizations`)} className="font-body-semibold underline">
            {t("ticketReference.setOrganizationReferences")}
          </Link>
        </p>
      )}

      {changed && (
        <p className="rounded-md bg-amber-50 dark:bg-amber-900/20 px-3 py-2 text-xs text-amber-800 dark:text-amber-200 mt-5">
          {offerConvert
            ? t("ticketReference.changeNoteConvert").replace("{count}", String(draftToConvert))
            : t("ticketReference.changeNote")}
        </p>
      )}
      <div className="flex flex-wrap justify-end gap-2 mt-3">
        {offerConvert ? (
          <>
            <Button size="sm" color="light" loading={saving} disabled={converting} onClick={save}>{t("ticketReference.saveOnly")}</Button>
            <Button size="sm" disabled={saving} onClick={() => setConfirmingConvert("save-and-convert")}>
              {saveAndConvertLabel}
            </Button>
          </>
        ) : (
          <Button size="sm" loading={saving} disabled={!changed || !prefixValid} onClick={save}>{t("ticketReference.save")}</Button>
        )}
      </div>

      <div data-setting="convert-ticket-references" className="mt-6 rounded-lg border border-red-300 dark:border-red-900/50 p-4">
        <p className="text-sm font-body-semibold text-heading">{t("ticketReference.convertTitle")}</p>
        <p className="text-xs text-muted mt-1">{t("ticketReference.convertHint").replace("{example}", current.example)}</p>
        <div className="flex items-center justify-end gap-3 mt-3">
          {changed
            ? <p className="text-xs text-muted">{t(offerConvert ? "ticketReference.convertBlockedOffer" : "ticketReference.convertBlocked")}</p>
            : nothingToConvert
              ? <p className="text-xs text-muted">{t("ticketReference.nothingToConvert")}</p>
              : current.toConvert !== undefined && <p className="text-xs text-muted">{t("ticketReference.toConvert").replace("{count}", String(current.toConvert))}</p>}
          <Button size="sm" color="danger-light" disabled={changed || nothingToConvert} onClick={() => setConfirmingConvert("convert")}>
            {t("ticketReference.convert")}
          </Button>
        </div>
      </div>

      {confirmingConvert && (
        <DeleteWorkspaceModal
          workspaceName={workspaceName}
          busy={converting}
          title={confirmingConvert === "save-and-convert" ? saveAndConvertLabel : t("ticketReference.convertTitle")}
          message={confirmingConvert === "save-and-convert"
            // The format the tickets will take is the one being saved
            ? (includeOrganization
              ? `${t("ticketReference.convertWarning")} ${t("ticketReference.convertWarningOrganization").replace("{example}", organizationPreview)}`
              : t("ticketReference.convertWarning"))
            : current.includeOrganization
              ? `${t("ticketReference.convertWarning")} ${t("ticketReference.convertWarningOrganization").replace("{example}", current.organizationExample ?? `${current.prefix}-${SAMPLE_ORGANIZATION}-…`)}`
              : t("ticketReference.convertWarning")}
          confirmLabel={confirmingConvert === "save-and-convert" ? saveAndConvertLabel : t("ticketReference.convert")}
          onConfirm={convert}
          onCancel={() => setConfirmingConvert(false)}
        />
      )}
    </div>
  );
}
