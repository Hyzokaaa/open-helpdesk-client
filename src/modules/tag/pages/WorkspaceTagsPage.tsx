import { useEffect, useState } from "react";

import { toast } from "react-toastify";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import { Tag, listTags, createTag, deleteTag } from "../services/tag.service";
import ColorPicker from "@modules/app/modules/ui/components/ColorPicker/ColorPicker";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import useTranslation from "@modules/app/i18n/useTranslation";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
export default function WorkspaceTagsPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { can } = usePermissions(workspaceSlug);
  const { t } = useTranslation();
  const [tags, setTags] = useState<Tag[]>([]);
  const [loading, setLoading] = useState(true);
  const [showSheet, setShowSheet] = useState(false);
  const [name, setName] = useState("");
  const [color, setColor] = useState("");
  const [creating, setCreating] = useState(false);

  const fetchTags = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listTags(workspaceSlug)
      .then(setTags)
      .catch(() => toast.error(t("tags.loadError")))
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchTags();
  }, [workspaceSlug]);

  const handleCreate = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceSlug) return;
    setCreating(true);
    try {
      await createTag(workspaceSlug, {
        name,
        color: color || undefined,
      });
      setName("");
      setColor("");
      setShowSheet(false);
      fetchTags();
      toast.success(t("tags.created"));
    } catch {
      toast.error(t("tags.createError"));
    } finally {
      setCreating(false);
    }
  };

  const [deleteId, setDeleteId] = useState<string | null>(null);

  const handleDelete = async () => {
    if (!workspaceSlug || !deleteId) return;
    try {
      await deleteTag(workspaceSlug, deleteId);
      setDeleteId(null);
      fetchTags();
      toast.success(t("tags.deleted"));
    } catch {
      toast.error(t("tags.deleteError"));
    }
  };

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-6">
        <h2 className="text-lg font-body-bold text-heading">{t("tags.title")}</h2>
        {can(P.TAG_CREATE) && (
          <Button size="sm" onClick={() => setShowSheet(true)}>
            {t("tags.new")}
          </Button>
        )}
      </div>

      {loading ? (
        <div className="flex justify-center py-12">
          <Spinner width={24} />
        </div>
      ) : tags.length === 0 ? (
        <EmptyState bordered icon="tags" title={t("emptyState.tags.title")} description={t("emptyState.tags.description")} />
      ) : (
        <div className="flex flex-wrap gap-2">
          {tags.map((tag) => (
            <div
              key={tag.id}
              className="flex items-center gap-2 bg-surface border border-border-input rounded-lg px-3 py-2"
            >
              {tag.color && (
                <span
                  className="w-3 h-3 rounded-full"
                  style={{ backgroundColor: tag.color }}
                />
              )}
              <span className="text-sm font-body-medium text-body">
                {tag.name}
              </span>
              {can(P.TAG_DELETE) && (
                <button
                  className="text-subtle hover:text-red-500 text-xs ml-1 cursor-pointer"
                  onClick={() => setDeleteId(tag.id)}
                >
                  ✕
                </button>
              )}
            </div>
          ))}
        </div>
      )}

      {showSheet && (
        <Sheet closeLabel={t("common.close")} onClose={() => setShowSheet(false)}>
          <h2 className="text-lg font-body-bold text-heading mb-6">
            {t("tags.new")}
          </h2>
          <form onSubmit={handleCreate}>
            <FormInput label={t("tags.name")} required>
              <Input
                placeholder={t("tags.namePlaceholder")}
                value={name}
                onChange={setName}
                autoFocus
              />
            </FormInput>
            <FormInput label={t("tags.color")}>
              <ColorPicker value={color || null} onChange={setColor} />
            </FormInput>
            <div className="flex justify-end gap-3">
              <Button size="sm" color="light" onClick={() => setShowSheet(false)}>
                {t("tags.cancel")}
              </Button>
              <Button type="submit" size="sm" loading={creating}>
                {t("tags.create")}
              </Button>
            </div>
          </form>
        </Sheet>
      )}

      {deleteId && (
        <ConfirmModal
          title={t("common.delete")}
          message={t("common.confirmDeleteMessage")}
          confirmLabel={t("common.delete")}
          danger
          onConfirm={handleDelete}
          onCancel={() => setDeleteId(null)}
        />
      )}
    </div>
  );
}
