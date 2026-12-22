import clsx from "clsx";

/**
 * The group drawing a team is shown with, wherever it is: teams have no avatar of their own. The
 * sidebar's "teams" icon is the same drawing.
 */
export function TeamGlyph({ className }: { className?: string }) {
  return (
    <svg aria-hidden="true" viewBox="0 0 20 20" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" className={className}>
      <circle cx="10" cy="6.5" r="2.25" />
      <path d="M6.25 15.5c.4-2.3 1.8-3.6 3.75-3.6s3.35 1.3 3.75 3.6" />
      <circle cx="4.5" cy="8.5" r="1.75" />
      <path d="M1.75 15c.3-1.6 1.2-2.6 2.6-2.8" />
      <circle cx="15.5" cy="8.5" r="1.75" />
      <path d="M18.25 15c-.3-1.6-1.2-2.6-2.6-2.8" />
    </svg>
  );
}

const SIZES = { sm: "size-6 rounded-md [&_svg]:size-3.5", md: "size-10 rounded-lg [&_svg]:size-5", lg: "size-12 rounded-xl [&_svg]:size-6" };

/** A team where a person would have their avatar (a page's header): its group drawing in a square, never a face. */
export default function TeamIcon({ size = "md", className }: { size?: keyof typeof SIZES; className?: string }) {
  return (
    <span className={clsx("inline-flex shrink-0 items-center justify-center bg-surface-hover text-body border border-border-card", SIZES[size], className)}>
      <TeamGlyph />
    </span>
  );
}
