import { useEffect, useState } from "react";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Textarea from "@modules/app/modules/ui/components/Textarea/Textarea";
import useTranslation from "@modules/app/i18n/useTranslation";
import useUnsavedChanges from "@modules/app/hooks/useUnsavedChanges";
import { SettingCard } from "./PersonParts";
import type { FieldStatus } from "./useFieldSave";

const MAX = 5000;

interface Props {
  value: string | null;
  status: FieldStatus;
  onSave: (notes: string) => void;
}

/** What the team keeps about the person in this workspace; they never see it. */
export default function PersonNotesCard({ value, status, onSave }: Props) {
  const { t } = useTranslation();
  const [draft, setDraft] = useState(value ?? "");
  useEffect(() => setDraft(value ?? ""), [value]);
  const dirty = draft.trim() !== (value ?? "").trim();
  useUnsavedChanges(dirty);

  return (
    <SettingCard title={t("person.notes")} hint={t("person.notesHint")}>
      <Textarea value={draft} onChange={(v) => setDraft(v.slice(0, MAX))} height={110} placeholder={t("person.notesPlaceholder")} />
      {dirty && (
        <div className="flex justify-end gap-2 mt-2">
          <Button size="xs" color="light" onClick={() => setDraft(value ?? "")}>{t("admin.cancel")}</Button>
          <Button size="xs" color="primary" loading={status === "saving"} onClick={() => onSave(draft)}>{t("settings.save")}</Button>
        </div>
      )}
    </SettingCard>
  );
}
