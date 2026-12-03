import clsx from "clsx";

export type StatusBadgeColor = "primary" | "yellow" | "green" | "red" | "gray" | "blue" | "purple" | "pink" | "teal" | "orange";

interface Props {
  label: string;
  color: StatusBadgeColor;
  size?: "sm" | "xs";
}

export default function StatusBadge({
  label,
  color,
  size = "sm",
}: Props) {
  return (
    <span
      // Never wider than its place: a long name wraps inside the badge instead of spilling out
      className={clsx(
        "flex items-center rounded w-max max-w-full font-body-medium",
        {
          "bg-badge-primary-bg text-badge-primary-text": color === "primary",
          "bg-yellow-100 dark:bg-yellow-900/40 text-yellow-700 dark:text-yellow-400": color === "yellow",
          "bg-green-100 dark:bg-green-900/40 text-green-700 dark:text-green-400": color === "green",
          "bg-red-100 dark:bg-red-900/40 text-red-700 dark:text-red-400": color === "red",
          "bg-gray-100 dark:bg-gray-700 text-secondary-text": color === "gray",
          "bg-blue-100 dark:bg-blue-900/40 text-blue-700 dark:text-blue-400": color === "blue",
          "bg-purple-100 dark:bg-purple-900/40 text-purple-700 dark:text-purple-400": color === "purple",
          "bg-pink-100 dark:bg-pink-900/40 text-pink-700 dark:text-pink-400": color === "pink",
          "bg-teal-100 dark:bg-teal-900/40 text-teal-700 dark:text-teal-400": color === "teal",
          "bg-orange-100 dark:bg-orange-900/40 text-orange-700 dark:text-orange-400": color === "orange",
        },
        {
          "px-2 py-1 text-xs": size === "sm",
          "px-1.5 py-0.5 text-exs": size === "xs",
        },
      )}
    >
      <span className="break-words">{label}</span>
    </span>
  );
}
