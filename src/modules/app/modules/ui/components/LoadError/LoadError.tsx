import clsx from "clsx";
import Button from "@modules/app/modules/ui/components/Button/Button";
import useTranslation from "@modules/app/i18n/useTranslation";

interface Props {
  /** What could not be loaded, in the reader's language. */
  message: string;
  /** Asks again; without it the box only says what failed. */
  onRetry?: () => void;
  className?: string;
}

/**
 * Where a page or a panel would show what it loaded, when the request failed: says so and offers to
 * ask again, instead of an empty list or a form that looks like nothing is saved.
 */
export default function LoadError({ message, onRetry, className }: Props) {
  const { t } = useTranslation();
  return (
    <div role="alert" className={clsx("rounded-lg border border-red-300 bg-red-50 dark:bg-red-950/30 px-3 py-2.5 text-sm text-red-700 dark:text-red-300", className)}>
      <p>{message}</p>
      {onRetry && (
        <Button size="xs" color="light" className="mt-2" onClick={onRetry}>{t("common.retry")}</Button>
      )}
    </div>
  );
}
