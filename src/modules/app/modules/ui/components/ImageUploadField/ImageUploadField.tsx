import { useRef, type ChangeEvent, type ReactNode } from "react";
import Button from "../Button/Button";
import BrandLogo from "@modules/app/components/BrandLogo";
import useTranslation from "@modules/app/i18n/useTranslation";

/** What the image is: a logo (wide or square) or an icon (square, shown small). */
export type ImageKind = "logo" | "icon";

/** What each kind takes: its size limit, shown in the hint and checked before uploading. */
export const IMAGE_MAX_BYTES: Record<ImageKind, number> = { logo: 1024 * 1024, icon: 512 * 1024 };
export const IMAGE_ACCEPT = "image/png,image/svg+xml,image/jpeg,image/webp";

interface Props {
  kind: ImageKind;
  title: string;
  /** Where it is shown, said before the size recommended for its kind. */
  hint?: string;
  /** The image it has; null when none. */
  src: string | null;
  /** Shown instead while it has none, with a line saying where it comes from (the installation's logo, say). */
  fallback?: { src: string; note: string } | null;
  uploading?: boolean;
  removing?: boolean;
  disabled?: boolean;
  /** A file chosen, already checked against the size limit. */
  onPick: (file: File) => void;
  /** Without it there is no "Remove". */
  onRemove?: () => void;
  /** Says the file is too large; the caller shows it. */
  onTooLarge: () => void;
  /** Something more under it. */
  children?: ReactNode;
}

/**
 * An image someone uploads (a logo, an icon): what it has now, "Upload" or "Change", "Remove", and
 * the size it should have for where it is shown, the same everywhere.
 */
export default function ImageUploadField({ kind, title, hint, src, fallback, uploading, removing, disabled, onPick, onRemove, onTooLarge, children }: Props) {
  const { t } = useTranslation();
  const fileRef = useRef<HTMLInputElement>(null);
  const shown = src ?? fallback?.src ?? null;

  const pick = (e: ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = "";
    if (!file) return;
    if (file.size > IMAGE_MAX_BYTES[kind]) { onTooLarge(); return; }
    onPick(file);
  };

  return (
    <div data-image-upload={kind}>
      <p className="text-xs font-body-bold text-heading mb-1">{title}</p>
      <p className="text-exs text-muted mb-3">
        {hint && <>{hint} </>}{t(`imageUpload.recommended.${kind}` as any)}
      </p>

      {shown && (
        <div className="flex items-center gap-3 mb-3">
          {kind === "logo"
            ? <BrandLogo src={shown} size="xl" className="rounded border border-border-card p-1" />
            : <img src={shown} alt="" className="w-12 h-12 object-contain rounded border border-border-card p-1" />}
          {src && onRemove && (
            <Button size="xs" color="danger" loading={removing} disabled={disabled} onClick={onRemove}>{t("imageUpload.remove")}</Button>
          )}
          {!src && fallback && <span className="text-exs text-muted">{fallback.note}</span>}
        </div>
      )}

      <div className="flex flex-wrap items-center gap-2">
        <Button size="xs" color="light" loading={uploading} disabled={disabled} onClick={() => fileRef.current?.click()}>
          {t(src ? "imageUpload.change" : "imageUpload.upload")}
        </Button>
        <span className="text-exs text-muted">
          {t("imageUpload.formats").replace("{size}", kind === "logo" ? "1 MB" : "512 KB")}
        </span>
      </div>
      <input ref={fileRef} type="file" accept={IMAGE_ACCEPT} className="hidden" onChange={pick} />
      {children}
    </div>
  );
}
