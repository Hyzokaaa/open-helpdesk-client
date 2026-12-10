import clsx from "clsx";
import { useEffect, useState } from "react";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";

import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import {
  Project,
  TicketCategoryDto,
  listProjects,
  createProject,
  updateProject,
  deleteProject,
  listCategories,
  addProjectCategory,
  removeProjectCategory,
  listProjectCategories,
  localizeCategories,
} from "../services/project.service";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";

const COLUMNS: TableColumn[] = [
  { key: "name", labelKey: "projects.name", hideable: false },
  { key: "description", labelKey: "projects.description", className: "hidden md:table-cell" },
  { key: "categories", labelKey: "projects.categories", className: "w-28" },
];

const COLOR_MAP: Record<string, string> = {
  red: "#ef4444",
  yellow: "#eab308",
  green: "#22c55e",
  blue: "#3b82f6",
  purple: "#a855f7",
  pink: "#ec4899",
  teal: "#14b8a6",
  orange: "#f97316",
  gray: "#6b7280",
};

export default function WorkspaceProjectsPage() {
  const { t, lang } = useTranslation();
  const table = useTableLayout("workspace.projects", COLUMNS);
  const workspaceSlug = useWorkspaceSlug();
  const { can } = usePermissions(workspaceSlug);
  const canManage = can(P.PROJECT_MANAGE);
  const [projects, setProjects] = useState<Project[]>([]);
  const [loading, setLoading] = useState(true);

  const [sheet, setSheet] = useState<
    | { mode: "create" }
    | { mode: "edit"; project: Project; categoriesLoading: boolean }
    | null
  >(null);
  const [name, setName] = useState("");
  const [description, setDescription] = useState("");
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [showDiscard, setShowDiscard] = useState(false);
  const [originalName, setOriginalName] = useState("");
  const [originalDescription, setOriginalDescription] = useState("");

  const isDirty = name !== originalName || description !== originalDescription;

  const [allCategories, setAllCategories] = useState<TicketCategoryDto[]>([]);
  const [projectCategoryIds, setProjectCategoryIds] = useState<Set<string>>(new Set());

  const fetchProjects = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listProjects(workspaceSlug)
      .then(setProjects)
      .catch(() => toast.error(t("common.loadError")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchProjects();
  }, [workspaceSlug]);

  const openCreate = () => {
    setName("");
    setDescription("");
    setOriginalName("");
    setOriginalDescription("");
    setProjectCategoryIds(new Set());
    setSheet({ mode: "create" });
  };

  const openEdit = (project: Project) => {
    if (!workspaceSlug) return;
    setName(project.name);
    setDescription(project.description || "");
    setOriginalName(project.name);
    setOriginalDescription(project.description || "");
    setSheet({ mode: "edit", project, categoriesLoading: true });

    Promise.all([
      listCategories(workspaceSlug, undefined, { lang }),
      listProjectCategories(workspaceSlug, project.id),
    ]).then(([cats, rawProjCats]) => {
      const projCats = localizeCategories(rawProjCats, lang);
      setAllCategories(cats);
      setProjectCategoryIds(new Set(projCats.map((c) => c.id)));
      setSheet((prev) => prev?.mode === "edit" ? { ...prev, categoriesLoading: false } : prev);
    }).catch(() => {
      toast.error(t("common.loadError"));
      setSheet((prev) => prev?.mode === "edit" ? { ...prev, categoriesLoading: false } : prev);
    });
  };

  const closeSheet = () => setSheet(null);

  const handleClose = () => {
    if (isDirty) {
      setShowDiscard(true);
    } else {
      closeSheet();
    }
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceSlug || !name.trim()) return;
    setSubmitting(true);
    try {
      if (sheet?.mode === "edit") {
        await updateProject(workspaceSlug, sheet.project.id, { name: name.trim(), description: description.trim() || null });
        toast.success(t("projects.updated"));
      } else {
        await createProject(workspaceSlug, { name: name.trim(), description: description.trim() || undefined });
        toast.success(t("projects.created"));
      }
      closeSheet();
      fetchProjects();
    } catch {
      toast.error(t("common.saveError"));
    } finally {
      setSubmitting(false);
    }
  };

  const toggleCategory = async (categoryId: string) => {
    if (!workspaceSlug || sheet?.mode !== "edit") return;
    const isSelected = projectCategoryIds.has(categoryId);
    try {
      if (isSelected) {
        await removeProjectCategory(workspaceSlug, sheet.project.id, categoryId);
        setProjectCategoryIds((prev) => { const next = new Set(prev); next.delete(categoryId); return next; });
      } else {
        await addProjectCategory(workspaceSlug, sheet.project.id, categoryId);
        setProjectCategoryIds((prev) => new Set(prev).add(categoryId));
      }
      fetchProjects();
    } catch {
      toast.error(t("common.saveError"));
    }
  };

  const handleDelete = async () => {
    if (!workspaceSlug || !deleteId) return;
    try {
      await deleteProject(workspaceSlug, deleteId);
      if (sheet?.mode === "edit" && sheet.project.id === deleteId) closeSheet();
      setDeleteId(null);
      fetchProjects();
      toast.success(t("projects.deleted"));
    } catch {
      toast.error(t("common.deleteError"));
    }
  };

  return (
    <div className="w-full">
      {loading ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : (
        <>
          <div className="flex items-center justify-between mb-6">
            <h2 className="text-lg font-body-bold text-heading">
              {t("projects.title")} ({projects.length})
            </h2>
            {canManage && <Button size="sm" onClick={openCreate}>{t("projects.new")}</Button>}
          </div>
          {projects.length === 0 ? (
            <EmptyState
              bordered
              icon="projects"
              title={t("emptyState.projects.title")}
              description={t("projects.emptyDescription")}
              action={canManage && <Button size="sm" onClick={openCreate}>{t("projects.new")}</Button>}
            />
          ) : (
          <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
            <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
              <thead>
                <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)}>
                  {(col) => (
                    <ColumnHeader key={col.key} layout={table.headerProps(col.key)} className={col.className}>
                      {t(col.labelKey)}
                    </ColumnHeader>
                  )}
                </LayoutHeaderRow>
              </thead>
              <tbody>
                {projects.map((p) => (
                  <tr key={p.id} className="border-b border-border-row last:border-0 hover:bg-surface-hover transition-colors">
                    {table.columns.map((col) => (
                      <td key={col.key} className={clsx("px-4 py-2.5", col.className)}>
                        {col.key === "name" && <span className="text-sm font-body-medium text-heading">{p.name}</span>}
                        {col.key === "description" && (p.description ? (
                          <span className={clsx("text-sm text-muted truncate block", !table.tableStyle && "max-w-xs")}>{p.description}</span>
                        ) : (
                          <span className="text-xs text-muted">—</span>
                        ))}
                        {col.key === "categories" && <span className="text-sm text-muted">{p.categoryCount ?? 0}</span>}
                      </td>
                    ))}
                    {/* Always present: the header's last cell holds the columns button */}
                    <td className="px-2 py-2.5 text-right">
                      {canManage && (
                        <ActionMenu label={t("common.moreActions")} items={[
                          { label: t("common.edit"), onClick: () => openEdit(p) },
                          { label: t("common.delete"), onClick: () => setDeleteId(p.id), danger: true },
                        ]} />
                      )}
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
          )}
        </>
      )}

      {sheet && (
        <Sheet closeLabel={t("common.close")} onClose={handleClose}>
          <h2 className="text-lg font-body-bold text-heading mb-6">
            {sheet.mode === "create" ? t("projects.new") : t("projects.editTitle")}
          </h2>
          <form onSubmit={handleSubmit}>
            <FormInput label={t("projects.name")} required>
              <Input value={name} onChange={setName} placeholder={t("projects.namePlaceholder")} autoFocus />
            </FormInput>
            <FormInput label={t("projects.description")}>
              <Input value={description} onChange={setDescription} />
            </FormInput>
            <div className="flex justify-end gap-3">
              <Button type="button" size="sm" color="light" onClick={handleClose}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" size="sm" loading={submitting} disabled={!name.trim()}>
                {sheet.mode === "create" ? t("projects.new") : t("common.save")}
              </Button>
            </div>
          </form>

          {sheet.mode === "edit" && (
            <div className="mt-6 pt-6 border-t border-border-card">
              <p className="text-xs font-body-semibold text-subtle uppercase mb-3">
                {t("projects.categories")} ({projectCategoryIds.size})
              </p>

              {sheet.categoriesLoading ? (
                <div className="flex justify-center py-6"><Spinner width={20} /></div>
              ) : allCategories.length === 0 ? (
                <p className="text-xs text-muted">{t("projects.noCategoriesHint")}</p>
              ) : (
                <div className="flex flex-wrap gap-2">
                  {allCategories.map((cat) => {
                    const isSelected = projectCategoryIds.has(cat.id);
                    return (
                      <button
                        key={cat.id}
                        type="button"
                        onClick={() => toggleCategory(cat.id)}
                        className={`flex items-center gap-2 px-3 py-2 rounded-lg border text-sm font-body-medium transition-colors cursor-pointer ${
                          isSelected
                            ? "bg-surface-active border-primary/30 text-heading"
                            : "bg-surface border-border-card text-muted opacity-60 hover:opacity-100"
                        }`}
                      >
                        <span className="w-3 h-3 rounded-full shrink-0" style={{ backgroundColor: COLOR_MAP[cat.color] || cat.color }} />
                        {cat.name}
                      </button>
                    );
                  })}
                </div>
              )}

              <div className="mt-6 pt-6 border-t border-border-card">
                <Button size="xs" color="danger" onClick={() => { closeSheet(); setDeleteId(sheet.project.id); }}>
                  {t("common.delete")}
                </Button>
              </div>
            </div>
          )}
        </Sheet>
      )}

      {deleteId && (
        <ConfirmModal
          title={t("common.delete")}
          message={t("projects.deleteMessage")}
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
