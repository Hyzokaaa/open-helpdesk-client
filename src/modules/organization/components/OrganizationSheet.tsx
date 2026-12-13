import { useEffect, useState, type FormEvent } from "react";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Stepper from "@modules/app/modules/ui/components/Stepper/Stepper";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import ImageUploadField from "@modules/app/modules/ui/components/ImageUploadField/ImageUploadField";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { TranslationKey } from "@modules/app/i18n/translations";
import type { HttpResponseError } from "@modules/app/modules/http/domain/http";
import type { StaffLookupItem } from "@modules/workspace/services/workspace.service";
import PersonLookupField from "@modules/workspace/components/PersonLookupField";
import {
  type Organization,
  type OrganizationImage,
  type OrganizationMember,
  addOrganizationMember,
  createOrganization,
  deleteOrganizationImage,
  listOrganizationMembers,
  removeOrganizationMember,
  updateOrganization,
  uploadOrganizationImage,
} from "../services/organization.service";
import { normalizeOrganizationReference, suggestOrganizationReference } from "../domain/organization-reference";
import OrganizationMembersTable from "./OrganizationMembersTable";

/** The server's reasons a reference is refused, by their stable code, in the user's language. */
const REFERENCE_ERRORS: Record<string, TranslationKey> = {
  "organization-reference-invalid": "organizations.referenceInvalid",
  "organization-reference-taken": "organizations.referenceTaken",
};

/** The steps of creating one: what it is, its images, who belongs to it. */
const STEPS = ["details", "images", "members"] as const;
type Step = (typeof STEPS)[number];

const IMAGES: OrganizationImage[] = ["logo", "icon"];

interface Props {
  workspaceSlug: string;
  /** Editing this one; without it, a new one is created step by step. */
  organization?: Organization | null;
  /** Opened from a "No reference" badge: straight to the field it asks for. */
  focusReference?: boolean;
  canManage: boolean;
  canOpenPeople: boolean;
  onClose: () => void;
  /** Something was saved: the list is loaded again. */
  onSaved: () => void;
}

const parseDomains = (input: string): string[] => input.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);

/**
 * Creating or editing an organization. Creating is a wizard with a stepper (details, logo and
 * icon, members) that saves everything once at the end; editing is one form where images and
 * members change as soon as they are chosen, and the rest with Save.
 */
export default function OrganizationSheet({ workspaceSlug, organization, focusReference = false, canManage, canOpenPeople, onClose, onSaved }: Props) {
  const { t } = useTranslation();
  const editing = !!organization;
  const [org, setOrg] = useState<Organization | null>(organization ?? null);

  const initial = {
    name: organization?.name ?? "",
    description: organization?.description ?? "",
    domains: organization?.domains.join(", ") ?? "",
    notes: organization?.notes ?? "",
    reference: organization?.reference ?? "",
  };
  const [name, setName] = useState(initial.name);
  const [description, setDescription] = useState(initial.description);
  const [domainsInput, setDomainsInput] = useState(initial.domains);
  const [notes, setNotes] = useState(initial.notes);
  const [reference, setReference] = useState(initial.reference);
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [showDiscard, setShowDiscard] = useState(false);
  const [step, setStep] = useState<Step>("details");

  // Creating: images and members chosen along the way, saved at the end
  const [pendingImages, setPendingImages] = useState<Partial<Record<OrganizationImage, { file: File; url: string }>>>({});
  const [pendingMembers, setPendingMembers] = useState<StaffLookupItem[]>([]);
  // Editing: what is being uploaded or removed right now
  const [busyImage, setBusyImage] = useState<{ kind: OrganizationImage; action: "upload" | "remove" } | null>(null);

  const [members, setMembers] = useState<OrganizationMember[]>([]);
  const [membersLoading, setMembersLoading] = useState(editing);
  const [addMember, setAddMember] = useState<StaffLookupItem | null>(null);

  useEffect(() => {
    if (!organization) return;
    listOrganizationMembers(workspaceSlug, organization.id)
      .then(setMembers)
      .catch(() => {})
      .finally(() => setMembersLoading(false));
  }, [workspaceSlug, organization]);

  // The previews of images not uploaded yet are let go of when the sheet closes
  useEffect(() => () => Object.values(pendingImages).forEach((p) => p && URL.revokeObjectURL(p.url)), [pendingImages]);

  const isDirty = name !== initial.name || description !== initial.description || domainsInput !== initial.domains
    || notes !== initial.notes || reference !== initial.reference
    || (!editing && (Object.keys(pendingImages).length > 0 || pendingMembers.length > 0));

  // Only offered, never saved on its own: a reference is chosen by the person
  const suggestedReference = reference ? "" : suggestOrganizationReference(name);
  const changeReference = (value: string) => {
    setReference(normalizeOrganizationReference(value));
    setReferenceError(null);
  };

  const close = () => (isDirty ? setShowDiscard(true) : onClose());

  const refusedReference = (err: unknown): boolean => {
    const code = (err as HttpResponseError)?.code;
    const key = code ? REFERENCE_ERRORS[code] : undefined;
    if (!key) return false;
    setReferenceError(t(key));
    return true;
  };

  /** Creating, at the end: the organization, then its images and members; a part that fails is said, the rest kept. */
  const create = async () => {
    let created: Organization;
    try {
      created = await createOrganization(workspaceSlug, {
        name,
        description: description || undefined,
        notes: notes || undefined,
        domains: parseDomains(domainsInput),
        reference: reference || null,
      });
    } catch (err) {
      // The reference is on the first step: back there to change it
      if (refusedReference(err)) setStep("details");
      else toast.error(t("common.saveError"));
      return;
    }
    let failed = 0;
    for (const kind of IMAGES) {
      const pending = pendingImages[kind];
      if (pending) await uploadOrganizationImage(workspaceSlug, created.id, kind, pending.file).catch(() => { failed++; });
    }
    for (const person of pendingMembers) {
      await addOrganizationMember(workspaceSlug, created.id, person.userId).catch(() => { failed++; });
    }
    if (failed > 0) toast.warning(t("organizations.createdPartly"));
    else toast.success(t("organizations.created"));
    onSaved();
    onClose();
  };

  const save = async () => {
    if (!org) return;
    try {
      await updateOrganization(workspaceSlug, org.id, {
        name,
        description: description || null,
        notes: notes || null,
        domains: parseDomains(domainsInput),
        reference: reference || null,
      });
      toast.success(t("organizations.updated"));
      onSaved();
      onClose();
    } catch (err) {
      if (!refusedReference(err)) toast.error(t("common.saveError"));
    }
  };

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (!editing && step !== "members") {
      if (step === "details" && !name.trim()) return;
      setStep(STEPS[STEPS.indexOf(step) + 1]);
      return;
    }
    setSubmitting(true);
    try {
      await (editing ? save() : create());
    } finally {
      setSubmitting(false);
    }
  };

  const pickImage = async (kind: OrganizationImage, file: File) => {
    if (!editing) {
      setPendingImages((prev) => {
        if (prev[kind]) URL.revokeObjectURL(prev[kind]!.url);
        return { ...prev, [kind]: { file, url: URL.createObjectURL(file) } };
      });
      return;
    }
    if (!org) return;
    setBusyImage({ kind, action: "upload" });
    try {
      const url = await uploadOrganizationImage(workspaceSlug, org.id, kind, file);
      setOrg({ ...org, [kind]: url });
      onSaved();
      toast.success(t(kind === "logo" ? "organizations.logoUpdated" : "organizations.iconUpdated"));
    } catch {
      toast.error(t("common.saveError"));
    } finally {
      setBusyImage(null);
    }
  };

  const removeImage = async (kind: OrganizationImage) => {
    if (!editing) {
      setPendingImages((prev) => {
        if (prev[kind]) URL.revokeObjectURL(prev[kind]!.url);
        const { [kind]: _removed, ...rest } = prev;
        return rest;
      });
      return;
    }
    if (!org) return;
    setBusyImage({ kind, action: "remove" });
    try {
      await deleteOrganizationImage(workspaceSlug, org.id, kind);
      setOrg({ ...org, [kind]: null });
      onSaved();
      toast.success(t(kind === "logo" ? "organizations.logoRemoved" : "organizations.iconRemoved"));
    } catch {
      toast.error(t("common.deleteError"));
    } finally {
      setBusyImage(null);
    }
  };

  const addPerson = async () => {
    if (!addMember) return;
    if (!editing) {
      setPendingMembers((prev) => (prev.some((p) => p.userId === addMember.userId) ? prev : [...prev, addMember]));
      setAddMember(null);
      return;
    }
    if (!org) return;
    try {
      await addOrganizationMember(workspaceSlug, org.id, addMember.userId);
      setAddMember(null);
      setMembers(await listOrganizationMembers(workspaceSlug, org.id));
      onSaved();
      toast.success(t("organizations.memberAdded"));
    } catch {
      toast.error(t("common.saveError"));
    }
  };

  const removeMember = async ({ userId }: OrganizationMember) => {
    if (!org) return;
    try {
      await removeOrganizationMember(workspaceSlug, org.id, userId);
      setMembers((prev) => prev.filter((m) => m.userId !== userId));
      onSaved();
      toast.success(t("organizations.memberRemoved"));
    } catch {
      toast.error(t("common.deleteError"));
    }
  };

  const details = (
    <>
      <FormInput label={t("organizations.name")} required>
        <Input placeholder="ABC Company" value={name} onChange={setName} autoFocus={!focusReference} />
      </FormInput>
      {/* The reference on its own row: its explanation, the suggestion and any error sit beside it, never under the name */}
      <FormInput label={t("organizations.reference")}>
        <div className="flex items-start gap-3">
          <div className="w-36 shrink-0">
            <Input
              placeholder={suggestedReference || "ABC"}
              value={reference}
              onChange={changeReference}
              maxLength={10}
              invalid={!!referenceError}
              describedBy="organization-reference-hint"
              autoFocus={focusReference}
            />
          </div>
          <div className="min-w-0 pt-0.5">
            <p id="organization-reference-hint" className={referenceError ? "text-exs text-red-600 dark:text-red-400" : "text-exs text-muted"}>
              {referenceError ?? t("organizations.referenceHint")}
            </p>
            {/* The suggestion shows in grey in the box; this sets it */}
            {suggestedReference && (
              <button type="button" onClick={() => changeReference(suggestedReference)} className="mt-0.5 text-exs text-primary hover:underline cursor-pointer font-body-semibold text-left">
                {t("organizations.useReference").replace("{reference}", suggestedReference)}
              </button>
            )}
          </div>
        </div>
      </FormInput>
      <FormInput label={t("organizations.description")}>
        <Input placeholder={t("organizations.descriptionPlaceholder")} value={description} onChange={setDescription} />
      </FormInput>
      <FormInput label={t("organizations.domains")}>
        <Input placeholder="abccompany.com, abccompany.co.uk" value={domainsInput} onChange={setDomainsInput} />
        <p className="text-exs text-muted mt-1">{t("organizations.domainsHint")}</p>
      </FormInput>
      <FormInput label={t("organizations.notes")}>
        <textarea
          className="w-full rounded-lg border border-border-card bg-surface px-3 py-2 text-sm text-heading placeholder:text-muted focus:outline-none focus:ring-1 focus:ring-primary-500 resize-y min-h-[60px]"
          placeholder={t("organizations.notesPlaceholder")}
          value={notes}
          onChange={(e) => setNotes(e.target.value)}
          rows={3}
        />
      </FormInput>
    </>
  );

  const images = (
    <div className="space-y-5 mb-4">
      {IMAGES.map((kind) => (
        <ImageUploadField
          key={kind}
          kind={kind}
          title={t(kind === "logo" ? "branding.logo" : "branding.icon")}
          hint={t(kind === "logo" ? "organizations.logoWhere" : "organizations.iconWhere")}
          src={editing ? org?.[kind] ?? null : pendingImages[kind]?.url ?? null}
          uploading={busyImage?.kind === kind && busyImage.action === "upload"}
          removing={busyImage?.kind === kind && busyImage.action === "remove"}
          disabled={!canManage}
          onPick={(file) => pickImage(kind, file)}
          onRemove={canManage ? () => removeImage(kind) : undefined}
          onTooLarge={() => toast.error(t(kind === "logo" ? "branding.logoTooLarge" : "branding.iconTooLarge"))}
        />
      ))}
    </div>
  );

  const memberCount = editing ? members.length : pendingMembers.length;
  const people = (
    <div className="mb-4">
      <p className="text-xs font-body-semibold text-heading mb-2">{t("organizations.members")} ({memberCount})</p>
      {canManage && (
        <div className="flex gap-2 mb-3">
          <div className="flex-1">
            <PersonLookupField
              workspaceSlug={workspaceSlug}
              value={addMember}
              onChange={setAddMember}
              excludeIds={editing ? members.map((m) => m.userId) : pendingMembers.map((m) => m.userId)}
              placeholder={t("organizations.addMember")}
              ariaLabel={t("organizations.addMember")}
            />
          </div>
          <Button type="button" size="sm" disabled={!addMember} onClick={addPerson}>{t("common.add")}</Button>
        </div>
      )}
      {editing ? (
        membersLoading ? (
          <div className="flex justify-center py-4"><Spinner width={16} /></div>
        ) : members.length === 0 ? (
          <p className="text-xs text-muted py-2">{t("organizations.noMembers")}</p>
        ) : (
          <OrganizationMembersTable workspaceSlug={workspaceSlug} members={members} canOpenPeople={canOpenPeople} onRemove={canManage ? removeMember : undefined} />
        )
      ) : pendingMembers.length === 0 ? (
        <p className="text-xs text-muted py-2">{t("organizations.noMembersYet")}</p>
      ) : (
        <ul className="divide-y divide-border-card rounded-lg border border-border-card">
          {pendingMembers.map((p) => (
            <li key={p.userId} className="flex items-center justify-between gap-3 px-3 py-2">
              <div className="min-w-0">
                <p className="text-sm text-heading truncate">{`${p.firstName} ${p.lastName}`.trim() || p.email}</p>
                <p className="text-exs text-muted truncate">{p.email}</p>
              </div>
              <button type="button" className="text-exs text-red-600 dark:text-red-400 hover:underline shrink-0" onClick={() => setPendingMembers((prev) => prev.filter((m) => m.userId !== p.userId))}>
                {t("common.remove")}
              </button>
            </li>
          ))}
        </ul>
      )}
    </div>
  );

  const stepIndex = STEPS.indexOf(step);
  return (
    <>
      <Sheet closeLabel={t("common.close")} onClose={close}>
        <h2 className="text-lg font-body-bold text-heading mb-6">{t(editing ? "organizations.editTitle" : "organizations.new")}</h2>
        {!editing && (
          <Stepper
            className="mb-6"
            ariaLabel={t("organizations.wizardSteps")}
            current={stepIndex}
            steps={STEPS.map((s) => ({ key: s, label: t(`organizations.step.${s}` as TranslationKey) }))}
          />
        )}
        <form onSubmit={submit}>
          {editing ? (
            <>
              {details}
              {images}
              {people}
            </>
          ) : step === "details" ? details : step === "images" ? images : people}

          <div className="flex justify-end gap-3">
            {!editing && stepIndex > 0 ? (
              <Button type="button" size="sm" color="light" onClick={() => setStep(STEPS[stepIndex - 1])}>{t("common.back")}</Button>
            ) : (
              <Button type="button" size="sm" color="light" onClick={close}>{t("common.cancel")}</Button>
            )}
            <Button type="submit" size="sm" loading={submitting} disabled={!name.trim()}>
              {editing ? t("common.save") : step === "members" ? t("organizations.create") : t("common.next")}
            </Button>
          </div>
        </form>
      </Sheet>

      {showDiscard && (
        <ConfirmModal
          title={t("discard.title")}
          message={t("discard.message")}
          confirmLabel={t("discard.confirm")}
          danger
          onConfirm={() => { setShowDiscard(false); onClose(); }}
          onCancel={() => setShowDiscard(false)}
        />
      )}
    </>
  );
}
