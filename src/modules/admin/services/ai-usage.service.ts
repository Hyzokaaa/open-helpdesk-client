import { http } from "@modules/app/modules/http/domain/http";

export type AiUsageGroupBy = "workspace" | "user" | "workspace-user";
export type AiUsageSortField = "name" | "calls" | "inputTokens" | "outputTokens" | "cost";
export type AiFeatureId = "improve" | "translate";

export interface AiUsageTokens {
  calls: number;
  inputTokens: number;
  outputTokens: number;
  cacheTokens: number;
  features: Record<AiFeatureId, { calls: number; tokens: number }>;
}

/** The installation's view adds what it cost: USD as an exact decimal string. */
export interface AiUsageTotals extends AiUsageTokens {
  cost: string;
  unpricedCalls: number;
}

export interface AiUsagePerson {
  id: string | null;
  name: string | null;
  email: string | null;
}

export interface AiUsageRow extends AiUsageTotals {
  workspace: { id: string; name: string | null } | null;
  user: AiUsagePerson | null;
}

export interface AiUsageReport {
  items: AiUsageRow[];
  total: number;
  page: number;
  limit: number;
  totals: AiUsageTotals;
  models: string[];
}

export interface WorkspaceAiUsageReport {
  items: (AiUsageTokens & { user: AiUsagePerson })[];
  total: number;
  page: number;
  limit: number;
  totals: AiUsageTokens;
}

export interface AiUsageParams {
  month: string;
  q?: string;
  sort?: string;
  order?: string;
  page: number;
  limit: number;
}

export interface SystemAiUsageParams extends AiUsageParams {
  groupBy?: AiUsageGroupBy;
  workspaceId?: string;
  feature?: AiFeatureId;
  model?: string;
}

export async function getSystemAiUsage(params: SystemAiUsageParams): Promise<AiUsageReport> {
  const res = await http.get<AiUsageReport>("/system/ai-usage", { params });
  return res.data;
}

export async function getWorkspaceAiUsage(slug: string, params: AiUsageParams): Promise<WorkspaceAiUsageReport> {
  const res = await http.get<WorkspaceAiUsageReport>(`/workspaces/${slug}/ai-usage`, { params });
  return res.data;
}
