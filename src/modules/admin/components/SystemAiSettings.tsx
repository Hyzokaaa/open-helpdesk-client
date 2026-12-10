import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import Button from "@modules/app/modules/ui/components/Button/Button";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Select from "@modules/app/modules/ui/components/Select/Select";
import useTranslation from "@modules/app/i18n/useTranslation";
import useConfig from "@modules/app/hooks/useConfig";
import { getPublicConfig } from "@modules/app/services/config.service";
import type { TranslationKey } from "@modules/app/i18n/translations";
import { AI_MODEL_EXAMPLES, AI_PROVIDER_NAMES, aiCanListModels, aiFormComplete, aiKeepsSavedKey } from "../domain/ai-settings";
import AiModelField from "./AiModelField";
import AiModelPricePanel from "./AiModelPricePanel";
import AiPriceCatalogPanel from "./AiPriceCatalogPanel";
import {
  AiModelListResult,
  AiModelOption,
  AiProviderId,
  AiProviderOption,
  AiTestResult,
  SystemAiSettingsDto,
  deleteSystemAi,
  getSystemAi,
  listSystemAiModels,
  saveSystemAi,
  testSystemAi,
} from "../services/system-ai.service";


/**
 * The installation's AI provider: the one that improves and translates replies in every workspace.
 * The key is saved encrypted and never comes back to the page.
 */
export default function SystemAiSettings() {
  const { t } = useTranslation();
  const { setInstallationAiEnabled } = useConfig();
  const [saved, setSaved] = useState<SystemAiSettingsDto | null>(null);
  const [options, setOptions] = useState<AiProviderOption[]>([]);
  const [loading, setLoading] = useState(true);
  const [provider, setProvider] = useState<AiProviderId>("anthropic");
  const [baseUrl, setBaseUrl] = useState("");
  const [model, setModel] = useState("");
  const [apiKey, setApiKey] = useState("");
  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<AiTestResult | null>(null);
  const [saving, setSaving] = useState(false);
  const [confirmDelete, setConfirmDelete] = useState(false);
  // Reloads the model's price after the published list changes
  const [priceRound, setPriceRound] = useState(0);
  const [models, setModels] = useState<AiModelOption[] | null>(null);
  const [modelsLoading, setModelsLoading] = useState(false);
  const [modelsFailure, setModelsFailure] = useState<Extract<AiModelListResult, { success: false }> | null>(null);

  const fill = (settings: SystemAiSettingsDto | null) => {
    setSaved(settings);
    setProvider(settings?.provider ?? "anthropic");
    setBaseUrl(settings?.baseUrl ?? "");
    setModel(settings?.model ?? "");
    setApiKey("");
    setTestResult(null);
  };

  useEffect(() => {
    getSystemAi()
      .then((res) => { setOptions(res.providers); fill(res.settings); })
      .finally(() => setLoading(false));
  }, []);

  useEffect(() => {
    setTestResult(null);
  }, [provider, baseUrl, model, apiKey]);

  // The provider's models, asked again when what reaches it changes; a short pause while typing
  useEffect(() => {
    setModels(null);
    setModelsFailure(null);
    const listed = options.find((o) => o.id === provider);
    if (!aiCanListModels(listed, { baseUrl, apiKey }, aiKeepsSavedKey(saved, options, provider, baseUrl))) {
      setModelsLoading(false);
      return;
    }
    let current = true;
    setModelsLoading(true);
    const timer = setTimeout(() => {
      listSystemAiModels({ provider, baseUrl: listed?.baseUrlEditable ? baseUrl.trim() || null : null, apiKey: apiKey.trim() || "__keep__" })
        .then((res) => {
          if (!current) return;
          if (res.success) setModels(res.models);
          else setModelsFailure(res);
        })
        .catch((err) => { if (current) setModelsFailure({ success: false, error: (err as HttpResponseError).message ?? "", errorCode: "provider-error" }); })
        .finally(() => { if (current) setModelsLoading(false); });
    }, 600);
    return () => { current = false; clearTimeout(timer); };
  }, [options, saved, provider, baseUrl, apiKey]);

  if (loading) return null;

  const option = options.find((o) => o.id === provider);
  const keepsSavedKey = aiKeepsSavedKey(saved, options, provider, baseUrl);
  const complete = aiFormComplete(option, { baseUrl, model, apiKey }, keepsSavedKey);
  // A new setup is tested first; a saved one can change its model without a new test
  const canSave = complete && (testResult?.success || !!saved);
  const input = () => ({ provider, baseUrl: option?.baseUrlEditable ? baseUrl.trim() || null : null, model: model.trim(), apiKey: apiKey.trim() || "__keep__" });
  const providerName = (id: AiProviderId) => (id === "openai-compatible" ? t("systemAi.provider.compatible") : AI_PROVIDER_NAMES[id]);

  const handleTest = async () => {
    setTesting(true);
    setTestResult(null);
    try {
      setTestResult(await testSystemAi(input()));
    } catch (err) {
      setTestResult({ success: false, error: (err as HttpResponseError).message || t("systemAi.testFailed"), errorCode: "provider-error" });
    } finally {
      setTesting(false);
    }
  };

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSave) return;
    setSaving(true);
    try {
      await saveSystemAi(input());
      const res = await getSystemAi();
      fill(res.settings);
      // The reply buttons show at once, as the server now decides, without reloading the app
      setInstallationAiEnabled((await getPublicConfig()).aiEnabled);
      toast.success(t("systemAi.saved"));
    } catch (err) {
      toast.error((err as HttpResponseError).message || t("systemAi.saveError"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    setConfirmDelete(false);
    try {
      await deleteSystemAi();
      fill(null);
      setInstallationAiEnabled(false);
      toast.success(t("systemAi.removed"));
    } catch (err) {
      toast.error((err as HttpResponseError).message);
    }
  };

  return (
    <div data-setting="system-ai" className="space-y-3">
      <p className="text-xs text-muted">{t("systemAi.description")}</p>

      {saved && (
        <div className="flex flex-wrap items-center justify-between gap-3 px-3 py-2.5 rounded-lg border border-border-card bg-surface">
          <div className="min-w-0">
            <p className="text-sm text-body font-body-medium break-all">{providerName(saved.provider)} · {saved.model}</p>
            {saved.baseUrl && <p className="text-exs text-muted break-all">{saved.baseUrl}</p>}
            {saved.keyUnreadable && <p className="text-exs text-amber-700 dark:text-amber-300 mt-1">{t("systemAi.keyUnreadable")}</p>}
          </div>
          <Button size="xs" color="danger-light" onClick={() => setConfirmDelete(true)}>{t("systemAi.turnOff")}</Button>
        </div>
      )}

      {/* The form first; the saved model's prices beside it when the section is wide, after it otherwise */}
      <div className="@container">
      <div className={saved ? "grid gap-4 @3xl:grid-cols-[minmax(0,1fr)_23rem] @3xl:items-start" : undefined}>
      {/* Enter in a field does not save half a form; on a button it still presses it */}
      <form onSubmit={handleSave} onKeyDown={(e) => { if (e.key === "Enter" && (e.target as HTMLElement).tagName === "INPUT") e.preventDefault(); }}>
        <div data-setting="system-ai-provider">
          <FormInput label={t("systemAi.provider")} required>
            <Select
              options={options.map((o) => o.id)}
              label={providerName}
              value={(id) => id === provider}
              onChange={(id) => { setProvider(id); setBaseUrl(""); }}
            />
          </FormInput>
        </div>

        {option?.baseUrlEditable && (
          <div data-setting="system-ai-base-url">
            <FormInput label={t("systemAi.baseUrl")} required={!option.defaultBaseUrl}>
              <Input value={baseUrl} onChange={setBaseUrl} placeholder={option.defaultBaseUrl ?? "https://llm.example.com/v1"} />
              <p className="text-exs text-muted mt-1">{t("systemAi.baseUrlHint")}</p>
            </FormInput>
          </div>
        )}

        <div data-setting="system-ai-model">
          <FormInput label={t("systemAi.model")} required>
            <AiModelField value={model} onChange={setModel} models={models} loading={modelsLoading} placeholder={AI_MODEL_EXAMPLES[provider] ?? t("systemAi.modelPlaceholder")} />
            {models && models.length > 0 && <p className="text-exs text-muted mt-1">{t(models.length === 1 ? "systemAi.modelsCountOne" : "systemAi.modelsCount").replace("{count}", String(models.length))}</p>}
            {modelsFailure && (
              <p className="text-exs text-muted mt-1" title={modelsFailure.error}>
                {t("systemAi.modelsUnavailable").replace("{reason}", t(`systemAi.error.${modelsFailure.errorCode}` as TranslationKey).toLowerCase())}
              </p>
            )}
            {!models && !modelsFailure && !modelsLoading && !option?.keyOptional && <p className="text-exs text-muted mt-1">{t("systemAi.modelsNeedKey")}</p>}
          </FormInput>
        </div>

        <div data-setting="system-ai-key">
          <FormInput label={t("systemAi.apiKey")} required={!option?.keyOptional && !keepsSavedKey}>
            <Input
              value={apiKey}
              onChange={setApiKey}
              type="password"
              // Not a sign-in: the browser offers no saved passwords, nor treats the model as a user name
              autoComplete="new-password"
              placeholder={keepsSavedKey ? t("savedPassword.placeholder") : option?.keyOptional ? t("systemAi.keyOptional") : ""}
            />
            {/* An unreadable key is already told on the saved card above */}
            {saved?.hasKey && !saved.keyUnreadable && !keepsSavedKey && !apiKey && (
              <p className="text-exs text-amber-700 dark:text-amber-300 mt-1">{t("systemAi.keyChanged")}</p>
            )}
          </FormInput>
        </div>

        <div data-setting="system-ai-test" className="flex flex-wrap items-center gap-3 mb-4">
          <Button size="xs" type="button" color="light" onClick={handleTest} loading={testing} disabled={!complete}>
            {t("systemAi.test")}
          </Button>
          <div role="status" className="min-w-0">
          {testResult?.success && <span className="text-exs text-green-700 dark:text-green-300">{t("systemAi.testSuccess").replace("{model}", testResult.model)}</span>}
          {testResult && !testResult.success && (
            <div className="text-exs">
              <p className="text-red-700 dark:text-red-300">{t(`systemAi.error.${testResult.errorCode}` as TranslationKey)}</p>
              {testResult.error && <p className="text-muted break-words mt-0.5">{testResult.error}</p>}
            </div>
          )}
          </div>
          {!testResult && !saved && <span className="text-exs text-muted">{t("systemAi.testRequired")}</span>}
        </div>

        <p className="text-exs text-muted mb-3">{t("systemAi.testCost")}</p>

        <Button size="sm" type="submit" full loading={saving} disabled={!canSave}>
          {t("settings.save")}
        </Button>
      </form>

      {saved && (
        <aside className="space-y-3" aria-label={t("systemAi.price.title")}>
          <AiModelPricePanel key={priceRound} provider={saved.provider} model={saved.model} showSource={false} showAllPricesLink />
          <AiPriceCatalogPanel onChanged={() => setPriceRound((n) => n + 1)} />
        </aside>
      )}
      </div>
      </div>

      {confirmDelete && (
        <ConfirmModal
          title={t("systemAi.turnOffTitle")}
          message={t("systemAi.turnOffMessage")}
          confirmLabel={t("systemAi.turnOff")}
          danger
          onConfirm={handleDelete}
          onCancel={() => setConfirmDelete(false)}
        />
      )}
    </div>
  );
}
