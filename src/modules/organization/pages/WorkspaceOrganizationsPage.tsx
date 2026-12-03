import { useEffect, useRef, useState } from "react";
import clsx from "clsx";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, horizontalListSortingStrategy } from "@dnd-kit/sortable";
import SortableTh from "@modules/app/modules/ui/components/SortableTh/SortableTh";
import useColumnDrag from "@modules/shared/hooks/useColumnDrag";
import { type OrganizationSortKey, type SortOrder, nextSort, sortOrganizations } from "../domain/organization-sort";
import { useParams } from "react-router";
import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import BrandLogo from "@modules/app/components/BrandLogo";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import useTranslation from "@modules/app/i18n/useTranslation";
import { TranslationKey } from "@modules/app/i18n/translations";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import Select from "@modules/app/modules/ui/components/Select/Select";
import {
  type Organization,
  type OrganizationMember,
  listOrganizations,
  createOrganization,
  updateOrganization,
  deleteOrganization,
  uploadOrganizationLogo,
  deleteOrganizationLogo,
  listOrganizationMembers,
  addOrganizationMember,
  removeOrganizationMember,
} from "../services/organization.service";
import {
  listMembers,
  type WorkspaceMember,
} from "@modules/workspace/services/workspace.service";
import { normalizeOrganizationReference, suggestOrganizationReference } from "../domain/organization-reference";

/** The server's reasons a reference is refused, by their stable code, in the user's language. */
const REFERENCE_ERRORS: Record<string, TranslationKey> = {
  "organization-reference-invalid": "organizations.referenceInvalid",
  "organization-reference-taken": "organizations.referenceTaken",
};

/** The list's columns, in their usual order; each can be dragged to another place, like the ticket list's. */
const ORGANIZATION_COLUMNS: { key: string; labelKey: TranslationKey; className?: string; numeric?: boolean; sortKey?: OrganizationSortKey }[] = [
  { key: "name", labelKey: "organizations.name", sortKey: "name" },
  { key: "domains", labelKey: "organizations.domains", className: "hidden md:table-cell" },
  { key: "members", labelKey: "organizations.members", className: "hidden sm:table-cell", numeric: true, sortKey: "members" },
  { key: "openTickets", labelKey: "organizations.openTickets", numeric: true, sortKey: "openTickets" },
  { key: "totalTickets", labelKey: "organizations.totalTickets", className: "hidden sm:table-cell", numeric: true, sortKey: "totalTickets" },
];

export default function WorkspaceOrganizationsPage() {
  const { workspaceSlug } = useParams();
  const { can } = usePermissions(workspaceSlug);
  const { t } = useTranslation();
  const { order, handleDragEnd, reorder } = useColumnDrag(ORGANIZATION_COLUMNS.map((c) => c.key));
  const sensors = useSensors(useSensor(PointerSensor));
  // Until a column is clicked the list keeps the server's order
  const [sort, setSort] = useState<{ key: OrganizationSortKey | null; order: SortOrder }>({ key: null, order: "ASC" });

  const [organizations, setOrganizations] = useState<Organization[]>([]);
  const [loading, setLoading] = useState(true);
  const [search, setSearch] = useState("");

  // Sheet state: null = closed, { mode: "create" } or { mode: "edit", org }
  const [sheet, setSheet] = useState<{ mode: "create" } | { mode: "edit"; org: Organization } | null>(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [domainsInput, setDomainsInput] = useState("");
  const [notes, setNotes] = useState("");
  const [reference, setReference] = useState("");
  const [referenceError, setReferenceError] = useState<string | null>(null);
  const [submitting, setSubmitting] = useState(false);
  const [uploading, setUploading] = useState(false);
  const fileRef = useRef<HTMLInputElement>(null);

  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [showDiscard, setShowDiscard] = useState(false);
  const [originalName, setOriginalName] = useState("");
  const [originalDescription, setOriginalDescription] = useState("");
  const [originalDomainsInput, setOriginalDomainsInput] = useState("");
  const [originalNotes, setOriginalNotes] = useState("");
  const [originalReference, setOriginalReference] = useState("");

  const isDirty = name !== originalName || description !== originalDescription || domainsInput !== originalDomainsInput || notes !== originalNotes
    || reference !== originalReference;

  // Members state (for edit sheet)
  const [orgMembers, setOrgMembers] = useState<OrganizationMember[]>([]);
  const [allContacts, setAllContacts] = useState<WorkspaceMember[]>([]);
  const [addMemberUserId, setAddMemberUserId] = useState<string | null>(null);
  const [membersLoading, setMembersLoading] = useState(false);

  const canManage = can(P.ORGANIZATION_MANAGE);

  const parseDomains = (input: string): string[] =>
    input.split(",").map((d) => d.trim().toLowerCase()).filter(Boolean);

  const fetchOrganizations = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listOrganizations(workspaceSlug)
      .then(setOrganizations)
      .catch(() => toast.error(t("common.loadError")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchOrganizations();
    if (workspaceSlug) listMembers(workspaceSlug).then(setAllContacts).catch(() => {});
  }, [workspaceSlug]);

  const openCreate = () => {
    setName("");
    setDescription("");
    setDomainsInput("");
    setNotes("");
    setReference("");
    setReferenceError(null);
    setOriginalName("");
    setOriginalDescription("");
    setOriginalDomainsInput("");
    setOriginalNotes("");
    setOriginalReference("");
    setSheet({ mode: "create" });
  };

  const openEdit = (org: Organization) => {
    setName(org.name);
    setDescription(org.description ?? "");
    setDomainsInput(org.domains.join(", "));
    setNotes(org.notes ?? "");
    setReference(org.reference ?? "");
    setReferenceError(null);
    setOriginalName(org.name);
    setOriginalDescription(org.description ?? "");
    setOriginalDomainsInput(org.domains.join(", "));
    setOriginalNotes(org.notes ?? "");
    setOriginalReference(org.reference ?? "");
    setSheet({ mode: "edit", org });
    setOrgMembers([]);
    setAddMemberUserId(null);
    if (workspaceSlug) {
      setMembersLoading(true);
      listOrganizationMembers(workspaceSlug, org.id)
        .then(setOrgMembers)
        .catch(() => {})
        .finally(() => setMembersLoading(false));
    }
  };

  const closeSheet = () => setSheet(null);

  // Only offered, never saved on its own: a reference is chosen by the person
  const suggestedReference = reference ? "" : suggestOrganizationReference(name);

  const changeReference = (value: string) => {
    setReference(normalizeOrganizationReference(value));
    setReferenceError(null);
  };

  const handleClose = () => {
    if (isDirty) {
      setShowDiscard(true);
    } else {
      closeSheet();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceSlug || !sheet) return;
    setSubmitting(true);
    try {
      if (sheet.mode === "create") {
        const created = await createOrganization(workspaceSlug, {
          name,
          description: description || undefined,
          domains: parseDomains(domainsInput),
          reference: reference || null,
        });
        toast.success(t("organizations.created"));
        fetchOrganizations();
        openEdit(created);
        setSubmitting(false);
        return;
      } else {
        await updateOrganization(workspaceSlug, sheet.org.id, {
          name,
          description: description || null,
          notes: notes || null,
          domains: parseDomains(domainsInput),
          reference: reference || null,
        });
        toast.success(t("organizations.updated"));
      }
      closeSheet();
      fetchOrganizations();
    } catch (err) {
      const e = err as HttpResponseError;
      const referenceKey = e?.code ? REFERENCE_ERRORS[e.code] : undefined;
      if (referenceKey) setReferenceError(t(referenceKey));
      else toast.error(t("common.saveError"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!workspaceSlug || !deleteId) return;
    try {
      await deleteOrganization(workspaceSlug, deleteId);
      setDeleteId(null);
      fetchOrganizations();
      toast.success(t("organizations.deleted"));
    } catch {
      toast.error(t("common.deleteError"));
    }
  };

  const handleLogoUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file || !workspaceSlug || !sheet || sheet.mode !== "edit") return;
    if (file.size > 1024 * 1024) {
      toast.error(t("branding.logoTooLarge"));
      return;
    }
    setUploading(true);
    try {
      const result = await uploadOrganizationLogo(workspaceSlug, sheet.org.id, file);
      setSheet({ mode: "edit", org: { ...sheet.org, logo: result.logo } });
      fetchOrganizations();
      toast.success(t("organizations.logoUpdated"));
    } catch {
      toast.error(t("common.saveError"));
    } finally {
      setUploading(false);
      if (fileRef.current) fileRef.current.value = "";
    }
  };

  const handleLogoDelete = async () => {
    if (!workspaceSlug || !sheet || sheet.mode !== "edit") return;
    try {
      await deleteOrganizationLogo(workspaceSlug, sheet.org.id);
      setSheet({ mode: "edit", org: { ...sheet.org, logo: null } });
      fetchOrganizations();
      toast.success(t("organizations.logoRemoved"));
    } catch {
      toast.error(t("common.deleteError"));
    }
  };

  const handleAddMember = async () => {
    if (!workspaceSlug || !sheet || sheet.mode !== "edit" || !addMemberUserId) return;
    try {
      await addOrganizationMember(workspaceSlug, sheet.org.id, addMemberUserId);
      setAddMemberUserId(null);
      const members = await listOrganizationMembers(workspaceSlug, sheet.org.id);
      setOrgMembers(members);
      toast.success(t("organizations.memberAdded"));
    } catch {
      toast.error(t("common.saveError"));
    }
  };

  const handleRemoveMember = async (userId: string) => {
    if (!workspaceSlug || !sheet || sheet.mode !== "edit") return;
    try {
      await removeOrganizationMember(workspaceSlug, sheet.org.id, userId);
      setOrgMembers((prev) => prev.filter((m) => m.userId !== userId));
      toast.success(t("organizations.memberRemoved"));
    } catch {
      toast.error(t("common.deleteError"));
    }
  };

  const availableContacts = allContacts.filter(
    (c) => !orgMembers.some((m) => m.userId === c.userId),
  );

  const editingLogo = sheet?.mode === "edit" ? sheet.org.logo : null;
  const query = search.toLowerCase();
  const visibleOrganizations = sortOrganizations(organizations.filter((o) =>
    !query || o.name.toLowerCase().includes(query) || o.domains.some((d) => d.includes(query))
    || !!o.reference?.toLowerCase().includes(query)), sort.key, sort.order);

  return (
    <div className="w-full">
      {loading ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : (
        <>
        <div className="flex items-center justify-between mb-4">
          <h2 className="text-lg font-body-bold text-heading">
            {t("organizations.title")} ({organizations.length})
          </h2>
          {canManage && (
            <Button size="sm" onClick={openCreate}>
              {t("organizations.new")}
            </Button>
          )}
        </div>
        {organizations.length > 5 && (
          <div className="mb-4">
            <Input placeholder={t("organizations.search")} value={search} onChange={setSearch} />
          </div>
        )}
        {organizations.length === 0 ? (
          <EmptyState
            bordered
            icon="organizations"
            title={t("emptyState.organizations.title")}
            description={t("organizations.emptyDescription")}
            action={canManage && <Button size="sm" onClick={openCreate}>{t("organizations.new")}</Button>}
          />
        ) : visibleOrganizations.length === 0 ? (
          <EmptyState
            bordered
            variant="no-results"
            icon="organizations"
            title={t("emptyState.organizations.noResults")}
            action={<Button size="sm" color="light" onClick={() => setSearch("")}>{t("emptyState.clearFilters")}</Button>}
          />
        ) : (
        <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd}>
        <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
          <table className="w-full">
            <thead>
              <SortableContext items={order} strategy={horizontalListSortingStrategy}>
              <tr className="border-b border-border-card bg-surface-hover">
                <th className="px-4 py-3 w-10" />
                {reorder(ORGANIZATION_COLUMNS).map((col) => (
                  <SortableTh
                    key={col.key}
                    id={col.key}
                    sortable={!!col.sortKey}
                    onClick={() => col.sortKey && setSort((current) => nextSort(current, col.sortKey!))}
                    className={clsx(col.className, col.numeric && "[&>div]:justify-end")}
                  >
                    {t(col.labelKey)}
                    {col.sortKey && sort.key === col.sortKey && (
                      <span className="text-primary">{sort.order === "ASC" ? "↑" : "↓"}</span>
                    )}
                  </SortableTh>
                ))}
                {canManage && <th className="px-2 py-3 w-10" />}
              </tr>
              </SortableContext>
            </thead>
            <tbody>
              {visibleOrganizations.map((org) => (
                <tr key={org.id} className="border-b border-border-row last:border-0 hover:bg-surface-hover transition-colors">
                  <td className="px-4 py-2.5">
                    {org.logo ? (
                      <BrandLogo src={org.logo} size="sm" />
                    ) : (
                      <div className="w-7 h-7 rounded bg-surface-hover flex items-center justify-center text-xs font-body-bold text-muted">
                        {org.name.charAt(0).toUpperCase()}
                      </div>
                    )}
                  </td>
                  {reorder(ORGANIZATION_COLUMNS).map((col) => (
                    <td key={col.key} className={clsx("px-4 py-2.5", col.className, col.numeric && "text-right")}>
                      {col.key === "name" && (
                        <>
                        <span className="text-sm font-body-medium text-heading">{org.name}</span>
                        {org.reference && (
                          <span className="ml-2 align-middle font-mono text-xs text-heading bg-surface-hover px-1.5 py-0.5 rounded">{org.reference}</span>
                        )}
                        {org.needsReference && (
                          // The workspace's references carry the organization: without a code its tickets go without it
                          canManage ? (
                            <button type="button" onClick={() => openEdit(org)} title={t("organizations.noReferenceHint")}
                              className="ml-2 align-middle text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/20 px-1.5 py-0.5 rounded cursor-pointer hover:underline">
                              {t("organizations.noReference")}
                            </button>
                          ) : (
                            <span title={t("organizations.noReferenceHint")} className="ml-2 align-middle text-xs text-amber-800 dark:text-amber-200 bg-amber-50 dark:bg-amber-900/20 px-1.5 py-0.5 rounded">
                              {t("organizations.noReference")}
                            </span>
                          )
                        )}
                        {org.description && (
                          <p className="text-xs text-muted truncate max-w-xs">{org.description}</p>
                        )}
                        </>
                      )}
                      {col.key === "domains" && (org.domains.length > 0 ? (
                        <div className="flex flex-wrap gap-1">
                          {org.domains.map((d) => (
                            <span key={d} className="text-xs bg-surface-hover text-heading px-2 py-0.5 rounded">{d}</span>
                          ))}
                        </div>
                      ) : (
                        <span className="text-xs text-muted">—</span>
                      ))}
                      {col.key === "members" && <span className="text-xs text-muted">{org.memberCount ?? 0}</span>}
                      {col.key === "openTickets" && <span className="text-xs text-muted">{org.tickets ? org.tickets.open : "—"}</span>}
                      {col.key === "totalTickets" && <span className="text-xs text-muted">{org.tickets ? org.tickets.total : "—"}</span>}
                    </td>
                  ))}
                  {canManage && (
                    <td className="px-2 py-2.5 text-right">
                      <ActionMenu label={t("common.moreActions")} items={[
                        { label: t("common.edit"), onClick: () => openEdit(org) },
                        { label: t("common.delete"), onClick: () => setDeleteId(org.id), danger: true },
                      ]} />
                    </td>
                  )}
                </tr>
              ))}
            </tbody>
          </table>
        </div>
        </DndContext>
        )}
        </>
      )}

      {/* Create / Edit Sheet */}
      {sheet && (
        <Sheet closeLabel={t("common.close")} onClose={handleClose}>
          <h2 className="text-lg font-body-bold text-heading mb-6">
            {sheet.mode === "create" ? t("organizations.new") : t("organizations.editTitle")}
          </h2>
          <form onSubmit={handleSubmit}>
            <FormInput label={t("organizations.name")} required>
              <Input placeholder="ABC Company" value={name} onChange={setName} autoFocus />
            </FormInput>
            <FormInput label={t("organizations.reference")} className="max-w-xs">
              <div className="flex items-center gap-2">
                <Input
                  placeholder={suggestedReference || "ABC"}
                  value={reference}
                  onChange={changeReference}
                  maxLength={10}
                  invalid={!!referenceError}
                  describedBy="organization-reference-hint"
                />
                {suggestedReference && (
                  <Button size="sm" color="light" type="button" className="shrink-0" onClick={() => changeReference(suggestedReference)}>
                    {t("organizations.useReference").replace("{reference}", suggestedReference)}
                  </Button>
                )}
              </div>
              <p
                id="organization-reference-hint"
                className={referenceError ? "text-exs text-red-600 dark:text-red-400 mt-1" : "text-exs text-muted mt-1"}
              >
                {referenceError ?? t("organizations.referenceHint")}
              </p>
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

            {/* Logo (only in edit mode) */}
            {sheet.mode === "edit" && (
              <div className="mb-4">
                <p className="text-xs font-body-semibold text-heading mb-2">{t("branding.logo")}</p>
                <div className="flex items-center gap-3">
                  {editingLogo && (
                    <>
                      <BrandLogo src={editingLogo} size="xl" className="rounded border border-border-card p-1" />
                      <Button type="button" size="xs" color="danger" onClick={handleLogoDelete}>
                        {t("branding.removeLogo")}
                      </Button>
                    </>
                  )}
                  <Button type="button" size="xs" color="light" loading={uploading} onClick={() => fileRef.current?.click()}>
                    {editingLogo ? t("branding.changeLogo") : t("branding.uploadLogo")}
                  </Button>
                </div>
                <input
                  ref={fileRef}
                  type="file"
                  accept="image/png,image/svg+xml,image/jpeg,image/webp"
                  className="hidden"
                  onChange={handleLogoUpload}
                />
                <p className="text-exs text-muted mt-1">PNG, SVG, JPEG, WebP. Max 1MB</p>
              </div>
            )}

            {/* Members (only in edit mode) */}
            {sheet.mode === "edit" && (
              <div className="mb-4">
                <p className="text-xs font-body-semibold text-heading mb-2">
                  {t("organizations.members")} ({orgMembers.length})
                </p>

                {canManage && availableContacts.length > 0 && (
                  <div className="flex gap-2 mb-3">
                    <div className="flex-1">
                      <Select
                        options={availableContacts}
                        label={(c) => `${c.firstName} ${c.lastName} (${c.email})`}
                        value={(c) => c.userId === addMemberUserId}
                        onChange={(c) => setAddMemberUserId(c.userId)}
                        placeholder={t("organizations.addMember")}
                      />
                    </div>
                    <Button type="button" size="sm" disabled={!addMemberUserId} onClick={handleAddMember}>
                      {t("common.add")}
                    </Button>
                  </div>
                )}

                {membersLoading ? (
                  <div className="flex justify-center py-4"><Spinner width={16} /></div>
                ) : orgMembers.length === 0 ? (
                  <p className="text-xs text-muted py-2">{t("organizations.noMembers")}</p>
                ) : (
                  <div className="bg-surface border border-border-card rounded-lg overflow-hidden">
                    <table className="w-full">
                      <thead>
                        <tr className="border-b border-border-card bg-surface-hover">
                          <th className="px-4 py-2 text-left text-xs font-body-semibold text-subtle uppercase">{t("admin.col.name")}</th>
                          <th className="px-4 py-2 text-left text-xs font-body-semibold text-subtle uppercase">{t("admin.col.email")}</th>
                          {canManage && <th className="px-2 py-2 w-10" />}
                        </tr>
                      </thead>
                      <tbody>
                        {orgMembers.map((m) => (
                          <tr key={m.userId} className="border-b border-border-row last:border-0">
                            <td className="px-4 py-2">
                              <span className="text-sm font-body-medium text-heading">{m.firstName} {m.lastName}</span>
                            </td>
                            <td className="px-4 py-2">
                              <span className="text-sm text-muted">{m.email}</span>
                            </td>
                            {canManage && (
                              <td className="px-2 py-2 text-right">
                                <button
                                  type="button"
                                  onClick={() => handleRemoveMember(m.userId)}
                                  className="text-xs text-muted hover:text-red-500 cursor-pointer transition-colors"
                                >
                                  ✕
                                </button>
                              </td>
                            )}
                          </tr>
                        ))}
                      </tbody>
                    </table>
                  </div>
                )}
              </div>
            )}

            <div className="flex justify-end gap-3">
              <Button type="button" size="sm" color="light" onClick={handleClose}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" size="sm" loading={submitting}>
                {sheet.mode === "create" ? t("organizations.create") : t("common.save")}
              </Button>
            </div>
          </form>
        </Sheet>
      )}

      {deleteId && (
        <ConfirmModal
          title={t("common.delete")}
          message={t("organizations.confirmDelete")}
          confirmLabel={t("common.delete")}
          danger
          onConfirm={handleDelete}
          onCancel={() => setDeleteId(null)}
        />
      )}

      {showDiscard && (
        <ConfirmModal
          title={t("discard.title")}
          message={t("discard.message")}
          confirmLabel={t("discard.confirm")}
          danger
          onConfirm={() => { setShowDiscard(false); closeSheet(); }}
          onCancel={() => setShowDiscard(false)}
        />
      )}
    </div>
  );
}
