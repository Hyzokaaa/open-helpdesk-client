import type { CustomerNoticeKind } from "@modules/shared/domain/customer-notices";
import type { TeamNoticeEvent } from "@modules/shared/domain/notice-choice";
import useWorkspaceFeatures from "./useWorkspaceFeatures";

/**
 * The notices of features the workspace does not have, which are never sent: its editors do not offer
 * them, and keep what was stored about them (withoutNoticeEvents, keepingNoticeEvents).
 */
export default function useHiddenNotices(workspaceSlug: string | undefined): { customer: CustomerNoticeKind[]; team: TeamNoticeEvent[] } {
  const features = useWorkspaceFeatures(workspaceSlug);
  return {
    customer: features.has("surveys") ? [] : ["satisfaction-survey"],
    team: features.has("sla") ? [] : ["sla-breached"],
  };
}
