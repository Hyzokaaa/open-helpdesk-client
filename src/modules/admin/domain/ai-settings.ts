import type { AiModelOption, AiProviderId, AiProviderOption, SystemAiSettingsDto } from "../services/system-ai.service";

/** Brand names stay as they are; only "another compatible server" is a phrase. */
export const AI_PROVIDER_NAMES: Record<Exclude<AiProviderId, "openai-compatible">, string> = {
  anthropic: "Anthropic (Claude)",
  openai: "OpenAI",
  gemini: "Google Gemini",
  groq: "Groq",
  mistral: "Mistral",
  openrouter: "OpenRouter",
  ollama: "Ollama",
};

/** Placeholder for the model field: an example only where it is stable enough to suggest. */
export const AI_MODEL_EXAMPLES: Partial<Record<AiProviderId, string>> = {
  anthropic: "claude-haiku-5-5",
  ollama: "llama3.2",
};

/** The address a provider is called at, as the server works it out. */
export function aiAddress(provider: AiProviderOption | undefined, typed: string): string | null {
  if (!provider) return null;
  const cleaned = typed.trim().replace(/\/+$/, "") || null;
  return provider.baseUrlEditable ? cleaned ?? provider.defaultBaseUrl : provider.defaultBaseUrl;
}

/**
 * Whether leaving the key empty keeps the saved one: only for the provider and address it was
 * saved for, and only while it can still be read. The server applies the same rule.
 */
export function aiKeepsSavedKey(saved: SystemAiSettingsDto | null, options: AiProviderOption[], provider: AiProviderId, typedAddress: string): boolean {
  if (!saved || !saved.hasKey || saved.keyUnreadable || saved.provider !== provider) return false;
  const option = options.find((o) => o.id === provider);
  const savedAddress = aiAddress(options.find((o) => o.id === saved.provider), saved.baseUrl ?? "");
  return (aiAddress(option, typedAddress) ?? "").toLowerCase() === (savedAddress ?? "").toLowerCase();
}

/** Whether the form has what a test or a save needs. */
export function aiFormComplete(option: AiProviderOption | undefined, form: { baseUrl: string; model: string; apiKey: string }, keepsSavedKey: boolean): boolean {
  if (!option || !form.model.trim()) return false;
  // Only servers whose address is typed need one; the others have their own (Anthropic's SDK knows it)
  if (option.baseUrlEditable && !aiAddress(option, form.baseUrl)) return false;
  return option.keyOptional || !!form.apiKey.trim() || keepsSavedKey;
}

/**
 * A price typed in a form, USD per million tokens, with a dot or a comma. Empty is `null` (not
 * set); anything else that is not a price from 0 to 100,000 is `undefined`.
 */
export function parseAiPrice(typed: string): number | null | undefined {
  const text = typed.trim().replace(",", ".");
  if (!text) return null;
  if (!/^\d+(\.\d+)?$/.test(text)) return undefined;
  const value = Number(text);
  return value <= 100_000 ? value : undefined;
}

/** A price per million tokens as shown: dollars, with the decimals it has and at least two. */
export function formatAiPrice(value: number): string {
  const decimals = Math.min(6, Math.max(2, (String(value).split(".")[1] ?? "").length));
  return `$${value.toFixed(decimals)}`;
}

/** The models whose id or name holds every word typed; the closest first, a few at a time. */
export function filterAiModels(models: AiModelOption[], typed: string, max = 50): AiModelOption[] {
  const words = typed.trim().toLowerCase().split(/\s+/).filter(Boolean);
  const matching = words.length
    ? models.filter((m) => {
        const text = `${m.id} ${m.name ?? ""}`.toLowerCase();
        return words.every((w) => text.includes(w));
      })
    : models;
  const query = typed.trim().toLowerCase();
  // Those that start with what was typed come before those that only contain it
  const starts = (m: AiModelOption) => (query && m.id.toLowerCase().startsWith(query) ? 0 : 1);
  return [...matching].sort((a, b) => starts(a) - starts(b)).slice(0, max);
}

/** Whether the provider can be asked for its models: its address is known and a key can be used. */
export function aiCanListModels(option: AiProviderOption | undefined, form: { baseUrl: string; apiKey: string }, keepsSavedKey: boolean): boolean {
  if (!option) return false;
  if (option.baseUrlEditable && !aiAddress(option, form.baseUrl)) return false;
  return option.keyOptional || !!form.apiKey.trim() || keepsSavedKey;
}

/** A price list's date (YYYY-MM-DD) as the reader writes dates; the text as it is if it is not one. */
export function formatListDate(version: string, locale: string): string {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(version)) return version;
  return new Date(`${version}T00:00:00Z`).toLocaleDateString(locale, { day: "numeric", month: "long", year: "numeric", timeZone: "UTC" });
}
