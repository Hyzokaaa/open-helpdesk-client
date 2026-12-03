import { useId } from "react";
import clsx from "clsx";
import useTranslation from "@modules/app/i18n/useTranslation";
import UserAvatar from "./UserAvatar";
import { AVATAR_STYLES, type AvatarStyle } from "../domain/avatar-style";

interface Props {
  /** The chosen style; null means "the installation's" (only offered with `installationStyle`). */
  value: AvatarStyle | null;
  /** A workspace's picker: the first choice keeps this, the installation's style. */
  installationStyle?: AvatarStyle;
  disabled?: boolean;
  onChange: (style: AvatarStyle | null) => void;
}

/** The same three people in every card, so the styles compare at a glance. */
const SAMPLE_PEOPLE = [
  { userId: "01SAMPLE0ANA", firstName: "Ana", lastName: "Rivera", team: true },
  { userId: "01SAMPLE0BEN", firstName: "Ben", lastName: "Carter" },
  { userId: "01SAMPLE0MEI", firstName: "Mei", lastName: "Chen" },
];

/** Avatar styles as radio cards, each drawing the sample people in its style. */
export default function AvatarStylePicker({ value, installationStyle, disabled, onChange }: Props) {
  const { t } = useTranslation();
  const name = useId();
  const choices: { key: string; style: AvatarStyle; chosen: AvatarStyle | null; label: string }[] = [
    ...(installationStyle
      ? [{ key: "installation", style: installationStyle, chosen: null, label: t("avatarStyle.installation").replace("{style}", t(`avatarStyle.${installationStyle}`)) }]
      : []),
    ...AVATAR_STYLES.map((style) => ({ key: style, style, chosen: style, label: t(`avatarStyle.${style}`) })),
  ];

  return (
    <fieldset disabled={disabled} className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-2">
      <legend className="sr-only">{t("avatarStyle.title")}</legend>
      {choices.map((choice) => {
        const checked = value === choice.chosen;
        return (
          <label
            key={choice.key}
            className={clsx(
              "flex flex-col gap-2 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors has-[:focus-visible]:ring-2 has-[:focus-visible]:ring-primary/40",
              checked ? "border-primary bg-primary/5" : "border-border-card hover:bg-surface-hover",
              disabled && "opacity-60 cursor-default",
            )}
          >
            <span className="flex items-center gap-2">
              <input type="radio" name={name} checked={checked} onChange={() => onChange(choice.chosen)} className="accent-primary" />
              <span className="text-sm text-body font-body-medium">{choice.label}</span>
            </span>
            <span className="flex items-center gap-1.5 ps-5" aria-hidden="true">
              {SAMPLE_PEOPLE.map((person) => (
                <UserAvatar key={person.userId} {...person} style={choice.style} size="md" />
              ))}
            </span>
          </label>
        );
      })}
    </fieldset>
  );
}
