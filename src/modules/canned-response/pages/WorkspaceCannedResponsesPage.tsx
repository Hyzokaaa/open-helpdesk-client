import clsx from "clsx";
import { useEffect, useState, useRef } from "react";

import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import MiniEditor, { MiniEditorRef } from "@modules/app/modules/ui/components/MiniEditor/MiniEditor";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import useTranslation from "@modules/app/i18n/useTranslation";
import LoadError from "@modules/app/modules/ui/components/LoadError/LoadError";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import {
  CannedResponse,
  listCannedResponses,
  createCannedResponse,
  updateCannedResponse,
  deleteCannedResponse,
} from "../services/canned-response.service";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";

const COLUMNS: TableColumn[] = [
  { key: "title", labelKey: "cannedResponses.titleLabel", hideable: false },
  { key: "content", labelKey: "cannedResponses.content" },
];

export default function WorkspaceCannedResponsesPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { can } = usePermissions(workspaceSlug);
  const { t } = useTranslation();
  const table = useTableLayout("workspace.canned-responses", COLUMNS);
  const [responses, setResponses] = useState<CannedResponse[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSheet, setShowSheet] = useState(false);
  const [editingId, setEditingId] = useState<string | null>(null);
  const [title, setTitle] = useState("");
  const [content, setContent] = useState("");
  const [saving, setSaving] = useState(false);
  const [showDiscard, setShowDiscard] = useState(false);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const editorRef = useRef<MiniEditorRef>(null);
  const [originalTitle, setOriginalTitle] = useState("");
  const [originalContent, setOriginalContent] = useState("");
  // The server refused the list to this person (403): no use trying again
  const [denied, setDenied] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);

  const isDirty = title !== originalTitle || content !== originalContent;

  const handleClose = () => {
    if (isDirty) {
      setShowDiscard(true);
    } else {
      setShowSheet(false);
    }
  };

  const fetchResponses = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listCannedResponses(workspaceSlug)
      .then((res) => { setResponses(res); setDenied(false); setLoadFailed(false); })
      // Not an empty list: the page says it could not load them and offers to try again
      .catch((err) => {
        // A refusal with a code of its own (e.g. a suspended account) is not about this person's role
        if (err?.status === 403 && !err?.errorCode) setDenied(true);
        else setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchResponses();
  }, [workspaceSlug]);

  const openCreate = () => {
    setEditingId(null);
    setTitle("");
    setContent("");
    setOriginalTitle("");
    setOriginalContent("");
    setShowSheet(true);
  };

  const openEdit = (r: CannedResponse) => {
    setEditingId(r.id);
    setTitle(r.title);
    setContent(r.content);
    setOriginalTitle(r.title);
    setOriginalContent(r.content);
    setShowSheet(true);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceSlug) return;
    if (!title.trim()) { toast.error(t("cannedResponses.titleRequired")); return; }
    const html = editorRef.current?.getHTML() || content;
    const finalContent = html === "<p></p>" ? "" : html;
    if (!finalContent) { toast.error(t("cannedResponses.contentRequired")); return; }
    setSaving(true);
    try {
      if (editingId) {
        await updateCannedResponse(workspaceSlug, editingId, { title: title.trim(), content: finalContent });
        toast.success(t("cannedResponses.updated"));
      } else {
        await createCannedResponse(workspaceSlug, { title: title.trim(), content: finalContent });
        toast.success(t("cannedResponses.created"));
      }
      setShowSheet(false);
      fetchResponses();
    } catch {
      toast.error(t("cannedResponses.error"));
    } finally {
      setSaving(false);
    }
  };

  const handleDelete = async () => {
    if (!workspaceSlug || !deleteId) return;
    await deleteCannedResponse(workspaceSlug, deleteId);
    setDeleteId(null);
    fetchResponses();
    toast.success(t("cannedResponses.deleted"));
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-4">
        <h2 className="text-lg font-body-bold text-heading">
          {t("cannedResponses.title")}
        </h2>
        {can(P.CANNED_RESPONSE_CREATE) && (
          <Button size="sm" onClick={openCreate}>
            {t("cannedResponses.new")}
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner width={24} />
        </div>
      ) : denied ? (
        <div className="text-center py-12">
          <p className="text-sm text-muted">{t("cannedResponses.noPermission")}</p>
        </div>
      ) : loadFailed ? (
        <LoadError message={t("cannedResponses.loadError")} onRetry={fetchResponses} />
      ) : responses.length === 0 ? (
        <EmptyState bordered icon="cannedResponses" title={t("emptyState.cannedResponses.title")} description={t("emptyState.cannedResponses.description")} />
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
              {responses.map((r) => (
                <tr key={r.id} className="border-b border-border-row">
                  {table.columns.map((col) => (
                    <td key={col.key} className={clsx("px-4 py-3", col.className)}>
                      {col.key === "title" && (
                        <span className="text-sm font-body-semibold text-heading">
                          {r.title}
                        </span>
                      )}
                      {col.key === "content" && (
                        <span className={clsx("text-sm text-subtle truncate block", !table.tableStyle && "max-w-md")}>
                          {r.content.replace(/<[^>]+>/g, "").replace(/&amp;/g, "&").replace(/&lt;/g, "<").replace(/&gt;/g, ">").replace(/&quot;/g, '"')}
                        </span>
                      )}
                    </td>
                  ))}
                  <td className="px-2 py-3">
                    <ActionMenu label={t("common.moreActions")}
                      items={[
                        ...(can(P.CANNED_RESPONSE_EDIT)
                          ? [{ label: t("cannedResponses.edit"), onClick: () => openEdit(r) }]
                          : []),
                        ...(can(P.CANNED_RESPONSE_DELETE)
                          ? [{ label: t("common.delete"), onClick: () => setDeleteId(r.id), danger: true }]
                          : []),
                      ]}
                    />
                  </td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}

      {deleteId && (
        <ConfirmModal
          title={t("cannedResponses.confirmDelete")}
          message={t("ticketDetail.deleteMessage")}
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
          onConfirm={() => { setShowDiscard(false); setShowSheet(false); }}
          onCancel={() => setShowDiscard(false)}
        />
      )}

      {showSheet && (
        <Sheet closeLabel={t("common.close")} onClose={handleClose}>
          <h2 className="text-lg font-body-bold text-heading mb-6">
            {editingId ? t("cannedResponses.edit") : t("cannedResponses.new")}
          </h2>
          <form onSubmit={handleSubmit}>
            <FormInput label={t("cannedResponses.titleLabel")} required>
              <Input
                placeholder={t("cannedResponses.titlePlaceholder")}
                value={title}
                onChange={setTitle}
                autoFocus
              />
            </FormInput>
            <FormInput label={t("cannedResponses.content")} required>
              <MiniEditor
                ref={editorRef}
                initialValue={content}
                placeholder={t("cannedResponses.contentPlaceholder")}
              />
            </FormInput>
            <div className="flex justify-end gap-3">
              <Button size="sm" color="light" onClick={handleClose}>
                {t("cannedResponses.cancel")}
              </Button>
              <Button type="submit" size="sm" loading={saving}>
                {editingId ? t("cannedResponses.save") : t("cannedResponses.create")}
              </Button>
            </div>
          </form>
        </Sheet>
      )}
    </div>
  );
}
