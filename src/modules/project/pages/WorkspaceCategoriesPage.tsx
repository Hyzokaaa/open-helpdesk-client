import { nameIn } from "@modules/app/i18n/localized-name";
import NameTranslationsField from "@modules/app/components/NameTranslationsField";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import clsx from "clsx";
import { useEffect, useState } from "react";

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
  TicketCategoryDto,
  listCategories,
  createCategory,
  updateCategory,
  deleteCategory,
} from "../services/project.service";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";

/** The colour dot has no header and never moves, so it is not one of these. */
const COLUMNS: TableColumn[] = [
  { key: "name", labelKey: "categories.name", hideable: false },
  { key: "slug", labelKey: "categories.slug", className: "hidden md:table-cell" },
];

function slugify(name: string): string {
  return name
    .toLowerCase()
    .trim()
    .replace(/[^a-z0-9\s-]/g, "")
    .replace(/\s+/g, "-")
    .replace(/-+/g, "-");
}

const COLORS = [
  { name: "Red", value: "red" },
  { name: "Yellow", value: "yellow" },
  { name: "Green", value: "green" },
  { name: "Blue", value: "blue" },
  { name: "Purple", value: "purple" },
  { name: "Pink", value: "pink" },
  { name: "Teal", value: "teal" },
  { name: "Orange", value: "orange" },
  { name: "Gray", value: "gray" },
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

export default function WorkspaceCategoriesPage() {
  const { t, lang } = useTranslation();
  const table = useTableLayout("workspace.categories", COLUMNS);
  const workspaceSlug = useWorkspaceSlug();
  const [categories, setCategories] = useState<TicketCategoryDto[]>([]);
  const [loading, setLoading] = useState(true);

  const [sheet, setSheet] = useState<
    | { mode: "create" }
    | { mode: "edit"; category: TicketCategoryDto }
    | null
  >(null);
  const [name, setName] = useState("");
  const [slug, setSlug] = useState("");
  const [color, setColor] = useState("blue");
  const [slugManual, setSlugManual] = useState(false);
  const [submitting, setSubmitting] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  // Agents see the categories; creating, editing and deleting them needs the manage permission
  const { can } = usePermissions(workspaceSlug);
  const canManage = can(P.CATEGORY_MANAGE);

  const fetchCategories = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listCategories(workspaceSlug)
      .then(setCategories)
      .catch(() => toast.error(t("common.loadError")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchCategories();
  }, [workspaceSlug]);

  const openCreate = () => {
    setName("");
    setSlug("");
    setColor("blue");
    setSlugManual(false);
    setSheet({ mode: "create" });
  };

  const openEdit = (cat: TicketCategoryDto) => {
    setName(cat.name);
    setSlug(cat.slug);
    setColor(cat.color);
    setSlugManual(true);
    setSheet({ mode: "edit", category: cat });
  };

  const closeSheet = () => setSheet(null);

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceSlug || !name.trim() || !slug.trim()) return;
    setSubmitting(true);
    try {
      if (sheet?.mode === "edit") {
        await updateCategory(workspaceSlug, sheet.category.id, { name: name.trim(), slug: slug.trim(), color });
        toast.success(t("categories.updated"));
      } else {
        await createCategory(workspaceSlug, { name: name.trim(), slug: slug.trim(), color });
        toast.success(t("categories.created"));
      }
      closeSheet();
      fetchCategories();
    } catch {
      toast.error(t("common.saveError"));
    } finally {
      setSubmitting(false);
    }
  };

  const handleDelete = async () => {
    if (!workspaceSlug || !deleteId) return;
    try {
      await deleteCategory(workspaceSlug, deleteId);
      if (sheet?.mode === "edit" && sheet.category.id === deleteId) closeSheet();
      setDeleteId(null);
      fetchCategories();
      toast.success(t("categories.deleted"));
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
              {t("categories.title")} ({categories.length})
            </h2>
            {canManage && <Button size="sm" onClick={openCreate}>{t("categories.new")}</Button>}
          </div>
          {categories.length === 0 ? (
            <EmptyState
              bordered
              icon="categories"
              title={t("emptyState.categories.title")}
              description={t("categories.emptyDescription")}
              action={canManage && <Button size="sm" onClick={openCreate}>{t("categories.new")}</Button>}
            />
          ) : (
          <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
            <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
              <thead>
                <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)} before={<th className="px-4 py-2 w-10" />}>
                  {(col) => (
                    <ColumnHeader key={col.key} layout={table.headerProps(col.key)} className={col.className}>
                      {t(col.labelKey)}
                    </ColumnHeader>
                  )}
                </LayoutHeaderRow>
              </thead>
              <tbody>
                {categories.map((cat) => (
                  <tr key={cat.id} className="border-b border-border-row last:border-0 hover:bg-surface-hover transition-colors">
                    <td className="px-4 py-2.5">
                      <span className="w-3.5 h-3.5 rounded-full inline-block" style={{ backgroundColor: COLOR_MAP[cat.color] || cat.color }} />
                    </td>
                    {table.columns.map((col) => (
                      <td key={col.key} className={clsx("px-4 py-2.5", col.className)}>
                        {col.key === "name" && <span className="text-sm font-body-medium text-heading">{nameIn(cat, lang)}</span>}
                        {col.key === "slug" && <span className="text-sm text-muted">{cat.slug}</span>}
                      </td>
                    ))}
                    <td className="px-2 py-2.5 text-right">
                      {canManage && (
                        <ActionMenu label={t("common.moreActions")} items={[
                          { label: t("common.edit"), onClick: () => openEdit(cat) },
                          { label: t("common.delete"), onClick: () => setDeleteId(cat.id), danger: true },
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
        <Sheet closeLabel={t("common.close")} onClose={closeSheet}>
          <h2 className="text-lg font-body-bold text-heading mb-6">
            {sheet.mode === "create" ? t("categories.new") : t("categories.editTitle")}
          </h2>
          <form onSubmit={handleSubmit}>
            <FormInput label={t("categories.name")} required>
              <Input
                value={name}
                onChange={(v) => {
                  setName(v);
                  if (!slugManual) setSlug(slugify(v));
                }}
                placeholder={t("categories.namePlaceholder")}
                autoFocus
              />
              <NameTranslationsField
                name={name.trim()}
                original={sheet.mode === "edit" ? { name: sheet.category.name, translations: sheet.category.translations } : null}
              />
            </FormInput>

            <FormInput label={t("categories.slug")}>
              <Input
                value={slug}
                onChange={(v) => { setSlug(v); setSlugManual(true); }}
                placeholder="auto-generated"
              />
              <p className="text-exs text-muted mt-1">{t("categories.slugHint")}</p>
            </FormInput>

            <FormInput label={t("categories.color")}>
              <div className="flex flex-wrap gap-2">
                {COLORS.map((c) => (
                  <button
                    key={c.value}
                    type="button"
                    onClick={() => setColor(c.value)}
                    className={`w-8 h-8 rounded-full border-2 cursor-pointer transition-all ${
                      color === c.value ? "border-heading scale-110" : "border-transparent opacity-70 hover:opacity-100"
                    }`}
                    style={{ backgroundColor: COLOR_MAP[c.value] }}
                    title={c.name}
                  />
                ))}
              </div>
            </FormInput>

            <div className="flex justify-end gap-3">
              <Button type="button" size="sm" color="light" onClick={closeSheet}>
                {t("common.cancel")}
              </Button>
              <Button type="submit" size="sm" loading={submitting} disabled={!name.trim() || !slug.trim()}>
                {sheet.mode === "create" ? t("categories.new") : t("common.save")}
              </Button>
            </div>
          </form>

          {sheet.mode === "edit" && (
            <div className="mt-6 pt-6 border-t border-border-card">
              <Button size="xs" color="danger" onClick={() => { closeSheet(); setDeleteId(sheet.category.id); }}>
                {t("common.delete")}
              </Button>
            </div>
          )}
        </Sheet>
      )}

      {deleteId && (
        <ConfirmModal
          title={t("common.delete")}
          message={t("categories.deleteMessage")}
          confirmLabel={t("common.delete")}
          danger
          onConfirm={handleDelete}
          onCancel={() => setDeleteId(null)}
        />
      )}
    </div>
  );
}
