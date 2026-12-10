import { http } from "@modules/app/modules/http/domain/http";

export type AiProviderId = "anthropic" | "openai" | "gemini" | "groq" | "mistral" | "openrouter" | "ollama" | "openai-compatible";

/** Why a test failed, for a plain explanation (the provider's own words come in `error`). */
export type AiTestErrorCode =
  | "invalid-key"
  | "model-not-found"
  | "quota"
  | "rate-limited"
  | "unreachable"
  | "private-network"
  | "refused"
  | "provider-error"
  | "ai-key-required";

export interface AiProviderOption {
  id: AiProviderId;
  defaultBaseUrl: string | null;
  baseUrlEditable: boolean;
  keyOptional: boolean;
}

export interface SystemAiSettingsDto {
  provider: AiProviderId;
  baseUrl: string | null;
  model: string;
  hasKey: boolean;
  /** Saved encrypted, but the encryption key changed: it has to be typed again. */
  keyUnreadable: boolean;
}

export interface SystemAiResponse {
  settings: SystemAiSettingsDto | null;
  providers: AiProviderOption[];
}

export interface SystemAiInput {
  provider: AiProviderId;
  baseUrl: string | null;
  model: string;
  /** A new key, or "__keep__" for the saved one. */
  apiKey: string;
}

/** A model the provider offers; the name only when it gives a friendlier one. */
export interface AiModelOption {
  id: string;
  name: string | null;
}

/** What listing a provider's models needs: the model is what is being chosen. */
export type SystemAiProviderInput = Omit<SystemAiInput, "model">;

export type AiModelListResult = { success: true; models: AiModelOption[] } | { success: false; error: string; errorCode: AiTestErrorCode };

export type AiTestResult = { success: true; model: string } | { success: false; error: string; errorCode: AiTestErrorCode };

export async function getSystemAi(): Promise<SystemAiResponse> {
  const res = await http.get<SystemAiResponse>("/system/ai-settings", { headers: { "X-Silent-Errors": "true" } });
  return res.data;
}

export async function saveSystemAi(data: SystemAiInput): Promise<void> {
  await http.post("/system/ai-settings", data);
}

export async function deleteSystemAi(): Promise<void> {
  await http.delete("/system/ai-settings");
}

export async function testSystemAi(data: SystemAiInput): Promise<AiTestResult> {
  const res = await http.post<AiTestResult>("/system/ai-settings/test", data);
  return res.data;
}

export async function listSystemAiModels(data: SystemAiProviderInput): Promise<AiModelListResult> {
  const res = await http.post<AiModelListResult>("/system/ai-settings/models", data, { headers: { "X-Silent-Errors": "true" } });
  return res.data;
}

/** USD per million tokens. */
export interface AiPriceRates {
  input: number;
  output: number;
  cacheRead?: number;
  cacheWrite?: number;
}

export interface AiModelPriceInfo {
  /** The price set here; it wins over the published one. */
  admin: { input: number; output: number; cacheRead: number | null; cacheWrite: number | null } | null;
  /** The published price, the date of the list, and the name it knows the model by. */
  published: { rates: AiPriceRates & { tiers?: (AiPriceRates & { abovePromptTokens: number })[] }; version: string; model: string; source: string } | null;
}

export interface AiModelPriceInput {
  provider: AiProviderId;
  model: string;
  input: number;
  output: number;
  cacheRead: number | null;
  cacheWrite: number | null;
}

export async function getAiModelPrice(provider: AiProviderId, model: string): Promise<AiModelPriceInfo> {
  const res = await http.get<AiModelPriceInfo>("/system/ai-settings/price", { params: { provider, model }, headers: { "X-Silent-Errors": "true" } });
  return res.data;
}

export async function setAiModelPrice(data: AiModelPriceInput): Promise<void> {
  await http.put("/system/ai-settings/price", data);
}

export async function removeAiModelPrice(provider: AiProviderId, model: string): Promise<void> {
  await http.delete("/system/ai-settings/price", { params: { provider, model } });
}

export interface AiPriceCatalogStatus {
  /** Where the published prices come from, to say so next to them. */
  source: { name: string; site: string; licence: string };
  autoRefresh: boolean;
  /** The date of the list in use; null before any was loaded. */
  listVersion: string | null;
  /** It came with the installed version, or was downloaded since. */
  origin: "release" | "downloaded" | null;
  releaseVersion: string;
  fetchedAt: string | null;
  lastAttemptAt: string | null;
  lastError: string | null;
}

export type AiPriceRefreshResult =
  | { status: "off" }
  | { status: "refreshed"; version: string; models: number }
  | { status: "failed"; error: string };

/** A model in the price list: its published price, the one set here, or both. */
export interface AiPriceListRow {
  provider: AiProviderId;
  model: string;
  published: (AiPriceRates & { tiers?: (AiPriceRates & { abovePromptTokens: number })[] }) | null;
  own: { input: number; output: number; cacheRead: number | null; cacheWrite: number | null } | null;
}

export interface AiPriceListPage {
  items: AiPriceListRow[];
  total: number;
  page: number;
  limit: number;
}

export async function listAiPrices(params: { provider?: string; q?: string; sort?: string; order?: string; page: number; limit: number }): Promise<AiPriceListPage> {
  const res = await http.get<AiPriceListPage>("/system/ai-settings/prices", { params });
  return res.data;
}

export async function getAiPriceCatalog(): Promise<AiPriceCatalogStatus> {
  const res = await http.get<AiPriceCatalogStatus>("/system/ai-settings/price-catalog", { headers: { "X-Silent-Errors": "true" } });
  return res.data;
}

export async function setAiPriceAutoRefresh(autoRefresh: boolean): Promise<AiPriceCatalogStatus> {
  const res = await http.put<AiPriceCatalogStatus>("/system/ai-settings/price-catalog", { autoRefresh });
  return res.data;
}

export async function refreshAiPrices(): Promise<AiPriceRefreshResult> {
  const res = await http.post<AiPriceRefreshResult>("/system/ai-settings/price-catalog/refresh");
  return res.data;
}
