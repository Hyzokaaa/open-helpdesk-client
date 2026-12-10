import { useEffect, useId, useRef, useState } from "react";
import { Link } from "react-router";
import { toast } from "react-toastify";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import useTranslation from "@modules/app/i18n/useTranslation";
import { formatAiPrice, formatListDate, parseAiPrice } from "../domain/ai-settings";
import {
  AiModelPriceInfo,
  AiProviderId,
  getAiModelPrice,
  removeAiModelPrice,
  setAiModelPrice,
} from "../services/system-ai.service";

interface Props {
  provider: AiProviderId;
  model: string;
  /** Says who publishes the price; off where the page already says it. */
  showSource?: boolean;
  /** Links to every model's price, from the AI settings. */
  showAllPricesLink?: boolean;
}

type PriceForm = { input: string; output: string; cacheRead: string; cacheWrite: string };

const EMPTY_FORM: PriceForm = { input: "", output: "", cacheRead: "", cacheWrite: "" };
const RATES = ["input", "output", "cacheRead", "cacheWrite"] as const;

const asText = (value: number | null | undefined) => (value === null || value === undefined ? "" : String(value));

/**
 * A model's price per million tokens, which costs each call: the published one, or one set here
 * (negotiated rates, a proxy, a model on the installation's own server).
 */
export default function AiModelPricePanel({ provider, model, showSource = true, showAllPricesLink = false }: Props) {
  const { t, lang } = useTranslation();
  const titleId = useId();
  const errorId = useId();
  const [info, setInfo] = useState<AiModelPriceInfo | null>(null);
  const [failed, setFailed] = useState(false);
  const [editing, setEditing] = useState(false);
  const [form, setForm] = useState<PriceForm>(EMPTY_FORM);
  const [saving, setSaving] = useState(false);
  const formRef = useRef<HTMLDivElement>(null);
  const editButtonRef = useRef<HTMLDivElement>(null);
  const returnFocus = useRef(false);

  useEffect(() => {
    let current = true;
    setInfo(null);
    setFailed(false);
    setEditing(false);
    getAiModelPrice(provider, model)
      .then((found) => { if (current) setInfo(found); })
      .catch(() => { if (current) setFailed(true); });
    return () => { current = false; };
  }, [provider, model]);

  // Focus follows the form: into it when it opens, back to the button when it closes
  useEffect(() => {
    if (editing) formRef.current?.querySelector("input")?.focus();
    else if (returnFocus.current) {
      returnFocus.current = false;
      editButtonRef.current?.querySelector("button")?.focus();
    }
  }, [editing]);

  /** A price, or a dash where there is none (cached tokens then cost the input price). */
  const priceCell = (value: number | null | undefined) => (value === null || value === undefined ? "—" : formatAiPrice(value));

  const parsed = {
    input: parseAiPrice(form.input),
    output: parseAiPrice(form.output),
    cacheRead: parseAiPrice(form.cacheRead),
    cacheWrite: parseAiPrice(form.cacheWrite),
  };
  const invalid = Object.values(parsed).includes(undefined);
  const formValid = typeof parsed.input === "number" && typeof parsed.output === "number" && !invalid;

  const startEditing = () => {
    const from = info?.admin ?? info?.published?.rates;
    setForm(from ? { input: asText(from.input), output: asText(from.output), cacheRead: asText(from.cacheRead), cacheWrite: asText(from.cacheWrite) } : EMPTY_FORM);
    setEditing(true);
  };

  const stopEditing = () => {
    returnFocus.current = true;
    setEditing(false);
  };

  const reload = async () => setInfo(await getAiModelPrice(provider, model));

  const handleSave = async () => {
    if (!formValid) return;
    setSaving(true);
    try {
      await setAiModelPrice({ provider, model, input: parsed.input as number, output: parsed.output as number, cacheRead: parsed.cacheRead ?? null, cacheWrite: parsed.cacheWrite ?? null });
      await reload();
      stopEditing();
      toast.success(t("systemAi.price.saved"));
    } catch (err) {
      toast.error((err as HttpResponseError).message);
    } finally {
      setSaving(false);
    }
  };

  const handleRemove = async () => {
    try {
      await removeAiModelPrice(provider, model);
      await reload();
      returnFocus.current = true;
      toast.success(t("systemAi.price.removed"));
    } catch (err) {
      toast.error((err as HttpResponseError).message);
    }
  };

  const shell = (children: React.ReactNode) => (
    <section data-setting="system-ai-price" aria-labelledby={titleId} className="px-3 py-2.5 rounded-lg border border-border-card bg-surface space-y-2">
      <h3 id={titleId} className="text-xs text-body font-body-semibold">{t("systemAi.price.title")}</h3>
      {children}
    </section>
  );

  if (failed) return shell(<p role="alert" className="text-exs text-red-700 dark:text-red-300">{t("systemAi.price.loadError")}</p>);
  if (!info) return shell(<div className="flex justify-center py-4"><Spinner width={16} /></div>);

  const { admin, published } = info;
  // Long-prompt prices are the published ones: a price set here has none, so they would mislead beside it
  const tier = admin ? undefined : published?.rates.tiers?.[0];
  const listDate = published ? formatListDate(published.version, lang) : "";

  return shell(
    <>
      {admin || published ? (
        <table className="w-full text-exs">
          <caption className="sr-only">{t("systemAi.price.caption").replace("{model}", model)}</caption>
          <thead>
            <tr className="text-muted align-bottom">
              <td className="py-0.5" />
              {admin && <th scope="col" className="text-right font-body-semibold text-primary py-0.5 pl-2">{t("systemAi.price.ownInUse")}</th>}
              {published && <th scope="col" className="text-right font-normal py-0.5 pl-2">{admin ? t("systemAi.price.publishedShort") : t("systemAi.price.publishedInUse")}</th>}
              {tier && <th scope="col" className="text-right font-normal py-0.5 pl-2">{t("systemAi.price.tierShort").replace("{tokens}", tier.abovePromptTokens.toLocaleString(lang))}</th>}
            </tr>
          </thead>
          <tbody className="tabular-nums">
            {RATES.map((key) => (
              <tr key={key} className="border-t border-border-row">
                <th scope="row" className="text-left font-normal text-muted py-1 whitespace-nowrap">{t(`systemAi.price.${key}` as const)}</th>
                {admin && <td className="text-right text-body font-body-medium py-1 pl-2">{priceCell(admin[key])}</td>}
                {published && <td className={admin ? "text-right text-muted py-1 pl-2" : "text-right text-body font-body-medium py-1 pl-2"}>{priceCell(published.rates[key])}</td>}
                {tier && <td className="text-right text-muted py-1 pl-2">{priceCell(tier[key])}</td>}
              </tr>
            ))}
          </tbody>
        </table>
      ) : (
        <p className="text-exs text-amber-700 dark:text-amber-300">{t("systemAi.price.none")}</p>
      )}

      {published && showSource && (
        <p className="text-exs text-muted">
          {published.source
            ? t("systemAi.price.publishedBy").replace("{source}", published.source).replace("{date}", listDate)
            : t("systemAi.price.publishedOn").replace("{date}", listDate)}
        </p>
      )}
      <p className="text-exs text-muted">{t("systemAi.price.hint")}</p>

      {editing ? (
        <div ref={formRef} className="pt-1">
          <div className="grid grid-cols-2 gap-x-3">
            {RATES.map((key) => (
              <FormInput key={key} label={t(`systemAi.price.${key}` as const)} required={key === "input" || key === "output"}>
                <Input
                  value={form[key]}
                  onChange={(v) => setForm({ ...form, [key]: v })}
                  inputMode="decimal"
                  invalid={parsed[key] === undefined}
                  describedBy={parsed[key] === undefined ? errorId : undefined}
                />
              </FormInput>
            ))}
          </div>
          {invalid && <p id={errorId} role="alert" className="text-exs text-red-700 dark:text-red-300 mb-1">{t("systemAi.price.invalid")}</p>}
          <p className="text-exs text-muted mb-2">{t("systemAi.price.formHint")}</p>
          <div className="flex gap-2">
            <Button size="xs" onClick={handleSave} loading={saving} disabled={!formValid}>{t("settings.save")}</Button>
            <Button size="xs" color="light" onClick={stopEditing}>{t("common.cancel")}</Button>
          </div>
        </div>
      ) : (
        <div ref={editButtonRef} className="flex flex-wrap gap-2 pt-1">
          <Button size="xs" color="light" onClick={startEditing}>{admin ? t("systemAi.price.edit") : t("systemAi.price.set")}</Button>
          {admin && <Button size="xs" color="light" onClick={handleRemove}>{published ? t("systemAi.price.remove") : t("systemAi.price.removeOwn")}</Button>}
        </div>
      )}

      {showAllPricesLink && (
        <p className="pt-1">
          <Link to="/dashboard/admin/ai-usage?tab=prices" className="text-xs text-primary hover:underline">{t("systemAi.prices.seeAll")}</Link>
        </p>
      )}
    </>,
  );
}
