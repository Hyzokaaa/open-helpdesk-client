import { SheetCloseButton } from "@modules/app/modules/ui/components/Sheet/Sheet";
import useTranslation from "@modules/app/i18n/useTranslation";

interface Props {
  /** The title (and any line under it) */
  children: React.ReactNode;
  /** Closing goes through the same path as Cancel, which asks first about unsaved changes */
  onClose: () => void;
}

/**
 * The title and close button of the mailbox sheets, kept at the top while the form scrolls. The
 * sheet's own floating close button sat over the fields on a narrow screen; this header has a
 * background, so the button never covers content. Its negative margins match Sheet's padding (p-6 pt-4).
 */
export default function MailboxSheetHeader({ children, onClose }: Props) {
  const { t } = useTranslation();
  return (
    <div className="sticky top-0 z-20 -mx-6 -mt-4 px-6 pt-4 pb-2 mb-1 bg-surface flex items-start justify-between gap-3">
      <div className="min-w-0">{children}</div>
      <SheetCloseButton label={t("common.close")} onClick={onClose} />
    </div>
  );
}
