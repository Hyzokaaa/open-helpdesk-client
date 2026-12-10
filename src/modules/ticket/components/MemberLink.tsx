import { useLayoutEffect, useRef, useState, type ReactNode } from "react";
import { createPortal } from "react-dom";
import UserAvatar from "@modules/user/components/UserAvatar";
import { isTeamRole } from "@modules/workspace/domain/team-role";
import useUser from "@modules/user/hooks/useUser";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
/** Room kept between a member card and the window's edges. */
const MARGIN = 8;

export type CardMember = { userId: string; firstName: string; lastName: string; email: string | null; role: string; avatarUrl?: string | null };

interface TriggerProps {
  userId: string;
  members: readonly CardMember[];
  navigate: (path: string) => void;
  workspaceSlug?: string;
  /** Which edge of the trigger the card lines up with. */
  anchor?: "left" | "right";
  /** False for a second trigger of the same person (the avatar next to the name), so the keyboard stops once. */
  focusable?: boolean;
  className?: string;
  /** Added only when the click opens the stats. */
  linkClassName?: string;
  children: ReactNode;
}

/** Opens the member's card on hover or focus and their stats on click. Without a member entry it renders the children as they are. */
export function MemberCardTrigger({ userId, members, navigate, workspaceSlug, anchor = "right", focusable = true, className = "", linkClassName = "", children }: TriggerProps) {
  const ref = useRef<HTMLButtonElement>(null);
  const [show, setShow] = useState(false);
  // One horizontal edge only: a card placed by its right edge takes its own width, instead of the
  // little room left between the trigger and the window, which squeezed the email out of it
  const [pos, setPos] = useState<{ top: number; left?: number; right?: number }>({ top: 0, left: 0 });
  const cardRef = useRef<HTMLDivElement>(null);
  const m = members.find((m) => m.userId === userId);

  // Measured before it is painted: a card that would run off a side of the window (a follower's
  // name near the left edge on a phone) is moved inside it, 8px from the edge
  useLayoutEffect(() => {
    const card = cardRef.current;
    if (!show || !card) return;
    const rect = card.getBoundingClientRect();
    const width = document.documentElement.clientWidth;
    if (rect.left < MARGIN) setPos((p) => ({ top: p.top, left: MARGIN }));
    else if (rect.right > width - MARGIN) setPos((p) => ({ top: p.top, right: MARGIN }));
  }, [show, pos]);
  const { user } = useUser();
  const { can } = usePermissions(workspaceSlug);
  // Someone else's stats need the report permission; without it the trigger only shows the card
  const canOpenStats = user?.id === userId || can(P.REPORT_VIEW);

  // A customer cannot list members: there is no profile to open
  if (!m) return <>{children}</>;

  const handleEnter = () => {
    if (!ref.current) return;
    // Every trigger of one row (avatar and name) places the card from the row, so it does not move between them
    const rect = (ref.current.closest("[data-card-anchor]") ?? ref.current).getBoundingClientRect();
    setPos(anchor === "left"
      ? { top: rect.bottom + 4, left: rect.left }
      : { top: rect.bottom + 4, right: document.documentElement.clientWidth - rect.right });
    setShow(true);
  };

  return (
    <>
      <button
        ref={ref}
        type="button"
        tabIndex={focusable ? undefined : -1}
        onClick={() => workspaceSlug && canOpenStats && navigate(workspacePath(workspaceSlug, `stats/${userId}`))}
        onMouseEnter={handleEnter}
        onMouseLeave={() => setShow(false)}
        onFocus={handleEnter}
        onBlur={() => setShow(false)}
        className={`${canOpenStats ? `cursor-pointer ${linkClassName}` : "cursor-default"} rounded-sm focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-primary/50 ${className}`}
      >
        {children}
      </button>
      {show && createPortal(
        <div
          ref={cardRef}
          className="fixed z-[9999] bg-surface border border-border-card rounded-lg shadow-lg p-3 min-w-[200px] w-max max-w-[min(360px,calc(100vw-16px))] text-left pointer-events-none flex items-center gap-3"
          style={{ top: pos.top, left: pos.left, right: pos.right }}
        >
          <UserAvatar avatarUrl={m.avatarUrl} userId={m.userId} firstName={m.firstName} lastName={m.lastName} team={isTeamRole(m.role)} size="lg" />
          <div className="min-w-0">
            <p className="text-sm font-body-semibold text-heading">{m.firstName} {m.lastName}</p>
            {m.email && <p className="text-xs text-muted mt-0.5 break-all">{m.email}</p>}
            {m.role && <p className="text-xs text-subtle mt-1 capitalize">{m.role}</p>}
          </div>
        </div>,
        document.body,
      )}
    </>
  );
}

interface Props {
  userId: string;
  members: readonly CardMember[];
  getMemberName: (id: string) => string;
  navigate: (path: string) => void;
  workspaceSlug?: string;
  align?: "left" | "right";
  /** Flows with surrounding text instead of taking its own line. */
  inline?: boolean;
  /** One line, cut with an ellipsis; the whole name shows on hover. For rows that must keep one height. */
  singleLine?: boolean;
}

export default function MemberLink({ userId, members, getMemberName, navigate, workspaceSlug, align = "right", inline, singleLine }: Props) {
  const alignClass = align === "left" ? "text-left" : "text-right";
  // A button is as wide as its text even as a block: max-w-full lets it be cut
  const wrapClass = singleLine ? "truncate max-w-full" : "break-words";
  const name = getMemberName(userId);
  const title = singleLine ? name : undefined;

  if (!members.some((m) => m.userId === userId)) {
    return (
      <span title={title} className={inline ? "text-body font-body-medium" : `${alignClass} min-w-0 block ${wrapClass} leading-snug text-body font-body-medium`}>
        {name}
      </span>
    );
  }

  return (
    <span title={title} className={inline ? "" : `${alignClass} min-w-0 ${singleLine ? "flex-1" : ""}`}>
      <MemberCardTrigger
        userId={userId}
        members={members}
        navigate={navigate}
        workspaceSlug={workspaceSlug}
        linkClassName="hover:text-primary"
        className={`text-body font-body-medium transition-colors ${
          inline ? "inline underline decoration-dotted underline-offset-2" : `block ${wrapClass} leading-snug ${alignClass}`
        }`}
      >
        {name}
      </MemberCardTrigger>
    </span>
  );
}
