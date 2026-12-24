import { useState } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Select from "@modules/app/modules/ui/components/Select/Select";
import useTranslation from "@modules/app/i18n/useTranslation";
import useWorkspaceOpening from "@modules/workspace/hooks/useWorkspaceOpening";
import { createWorkspace } from "@modules/workspace/services/workspace.service";
import WorkspaceLanguageField, { initialWorkspaceLanguage } from "@modules/workspace/components/WorkspaceLanguageField";
import { createInvitationBatch } from "@modules/workspace/services/invitation.service";
import { findInvalidEmails } from "@modules/shared/domain/is-valid-email";
import Label from "@modules/app/modules/ui/components/Label/Label";

interface Invite {
  email: string;
  role: string;
}

interface Props {
  onDone: () => void;
  onSkip: () => void;
}

export default function StepWorkspace({ onDone, onSkip }: Props) {
  const { t, lang } = useTranslation();
  const [workspaceName, setWorkspaceName] = useState("");
  const [language, setLanguage] = useState(() => initialWorkspaceLanguage(lang));
  const [invites, setInvites] = useState<Invite[]>([{ email: "", role: "agent" }]);
  const [loading, setLoading] = useState(false);
  const opening = useWorkspaceOpening();

  const updateInvite = (index: number, field: keyof Invite, value: string) => {
    setInvites((prev) => prev.map((inv, i) => (i === index ? { ...inv, [field]: value } : inv)));
  };

  const addInvite = () => {
    setInvites((prev) => [...prev, { email: "", role: "agent" }]);
  };

  const removeInvite = (index: number) => {
    setInvites((prev) => prev.filter((_, i) => i !== index));
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceName.trim()) return;

    // Validate before creating the workspace: a rejected invitation batch after it exists
    // would make the user resubmit and create a second workspace.
    const invalid = findInvalidEmails(invites.map((i) => i.email));
    if (invalid.length > 0) {
      toast.error(t("invitations.invalidEmails").replace("{emails}", invalid.join(", ")));
      return;
    }

    setLoading(true);
    let ws: { slug: string } | null;
    try {
      ws = await opening.open({ kind: "create", name: workspaceName.trim() }, (confirmation) =>
        createWorkspace({ name: workspaceName.trim(), description: "", defaultLanguage: language, confirmation }));
    } catch (err: unknown) {
      // Nothing was created: the form stays as it is, to try again
      const error = err as { message?: string; handled?: boolean };
      if (!error?.handled) toast.error(error?.message || t("onboarding.workspaceError"));
      setLoading(false);
      return;
    }
    if (!ws) {
      setLoading(false);
      return;
    }

    // From here the workspace exists: whatever happens to the invitations, the step is done, so
    // sending the form again never creates a second workspace. Those not sent are named.
    const validInvites = invites
      .filter((i) => i.email.trim())
      .map((i) => ({ ...i, email: i.email.trim() }));
    let notSent: string[] = [];
    if (validInvites.length > 0) {
      try {
        const results = await createInvitationBatch(ws.slug, validInvites);
        notSent = results.filter((r) => r.status === "error").map((r) => r.email);
      } catch {
        // Why it was refused (e.g. the account's agent limit) is explained by the app's error handling
        notSent = validInvites.map((i) => i.email);
      }
    }

    toast.success(t("onboarding.workspaceCreated"));
    if (notSent.length > 0) toast.warning(t("onboarding.invitesNotSent").replace("{emails}", notSent.join(", ")));
    setLoading(false);
    onDone();
  };

  return (
    <div className="bg-surface rounded-card border-card p-8">
      {opening.dialog}
      <h2 className="text-lg font-body-bold text-heading mb-1">{t("onboarding.setupWorkspace")}</h2>
      <p className="text-sm text-muted mb-6">{t("onboarding.setupWorkspaceDesc")}</p>

      <form onSubmit={handleSubmit}>
        <FormInput label={t("onboarding.workspaceName")} required>
          <Input
            placeholder={t("onboarding.workspaceNamePlaceholder")}
            value={workspaceName}
            onChange={setWorkspaceName}
          />
        </FormInput>

        <WorkspaceLanguageField value={language} onChange={setLanguage} />

        <div className="mb-4">
          <div className="flex items-center justify-between mb-2">
            <Label>{t("onboarding.inviteMembers")}</Label>
          </div>

          <div className="flex flex-col gap-2">
            {invites.map((inv, i) => (
              <div key={i} className="flex gap-2 items-start">
                <div className="flex-1">
                  <Input
                    type="email"
                    placeholder="email@example.com"
                    value={inv.email}
                    onChange={(v) => updateInvite(i, "email", v)}
                  />
                </div>
                <div className="w-28">
                  <Select
                    options={["agent", "admin"]}
                    label={(r) => r === "admin" ? "Admin" : "Agent"}
                    value={(r) => r === inv.role}
                    onChange={(r) => updateInvite(i, "role", r)}
                  />
                </div>
                {invites.length > 1 && (
                  <button
                    type="button"
                    onClick={() => removeInvite(i)}
                    className="text-muted hover:text-danger text-sm mt-2 cursor-pointer"
                  >
                    x
                  </button>
                )}
              </div>
            ))}
          </div>

          <button
            type="button"
            onClick={addInvite}
            className="text-xs text-primary hover:underline mt-2 cursor-pointer"
          >
            + {t("onboarding.addAnother")}
          </button>
        </div>

        <div className="flex flex-col gap-2">
          <Button type="submit" full loading={loading} disabled={!workspaceName.trim()}>
            {t("onboarding.createAndFinish")}
          </Button>
          <Button type="button" full color="light" onClick={onSkip}>
            {t("onboarding.skipForNow")}
          </Button>
        </div>
      </form>
    </div>
  );
}
