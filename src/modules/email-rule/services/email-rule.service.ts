import { http } from "@modules/app/modules/http/domain/http";
import type { StaffLookupItem } from "@modules/workspace/services/workspace.service";
import type { RuleConditionSet } from "../domain/rule-conditions";
import type { RuleAction } from "../domain/rule-actions";

export type { RuleCondition, RuleConditionLine, RuleConditionSet } from "../domain/rule-conditions";
export type { RuleAction } from "../domain/rule-actions";

export interface EmailRule {
  id: string;
  name: string;
  position: number;
  isActive: boolean;
  /** When this rule matches, the rules below it do not run. */
  stopProcessing: boolean;
  mailboxIds: string[];
  /** Any of these sets must match; an empty list matches every email. */
  conditions: RuleConditionSet[];
  actions: RuleAction[];
}

type RuleInput = Pick<EmailRule, "name" | "conditions" | "actions"> & Partial<Pick<EmailRule, "mailboxIds" | "stopProcessing">>;

export interface EmailRuleList {
  rules: EmailRule[];
  /** The people the actions point at, by id; who left the workspace is not here. */
  people: Record<string, StaffLookupItem>;
}

export async function listEmailRules(workspaceSlug: string): Promise<EmailRuleList> {
  const res = await http.get<EmailRuleList>(`/workspaces/${workspaceSlug}/email-rules`);
  return res.data;
}

export async function createEmailRule(workspaceSlug: string, data: RuleInput): Promise<{ id: string }> {
  const res = await http.post(`/workspaces/${workspaceSlug}/email-rules`, data);
  return res.data;
}

export async function updateEmailRule(
  workspaceSlug: string,
  id: string,
  data: Partial<Pick<EmailRule, "name" | "isActive" | "stopProcessing" | "mailboxIds" | "conditions" | "actions">>,
): Promise<void> {
  await http.patch(`/workspaces/${workspaceSlug}/email-rules/${id}`, data);
}

export async function deleteEmailRule(workspaceSlug: string, id: string): Promise<void> {
  await http.delete(`/workspaces/${workspaceSlug}/email-rules/${id}`);
}

export async function reorderEmailRules(workspaceSlug: string, orderedIds: string[]): Promise<void> {
  await http.put(`/workspaces/${workspaceSlug}/email-rules/reorder`, { orderedIds });
}
