import { listTeams } from "@modules/team/services/team.service";
import { CUSTOMER_NOTICE_KINDS } from "@modules/shared/domain/customer-notices";
import { CUSTOMER_NOTICE_WAYS, TEAM_NOTICE_EVENTS, TEAM_NOTICE_WAYS, noticeChoiceSummary, withoutNoticeEvents } from "@modules/shared/domain/notice-choice";
import clsx from "clsx";
import { useEffect, useMemo, useState } from "react";

import { toast } from "react-toastify";
import { DndContext, closestCenter, PointerSensor, useSensor, useSensors } from "@dnd-kit/core";
import { SortableContext, verticalListSortingStrategy, useSortable } from "@dnd-kit/sortable";
import { CSS } from "@dnd-kit/utilities";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import Sheet from "@modules/app/modules/ui/components/Sheet/Sheet";
import Switch from "@modules/app/modules/ui/components/Switch/Switch";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import StatusBadge from "@modules/app/modules/ui/components/StatusBadge/StatusBadge";
import ActionMenu from "@modules/app/modules/ui/components/ActionMenu/ActionMenu";
import EmptyState from "@modules/app/modules/ui/components/EmptyState/EmptyState";
import LoadError from "@modules/app/modules/ui/components/LoadError/LoadError";
import NoPermission from "@modules/app/modules/ui/components/NoPermission/NoPermission";
import { isPermissionDenied } from "@modules/app/modules/http/domain/permission-denied";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { HttpResponseError } from "@modules/app/modules/http/domain/http";
import { nameIn } from "@modules/app/i18n/localized-name";
import useHiddenNotices from "@modules/workspace/hooks/useHiddenNotices";
import usePermissions from "@modules/workspace/hooks/usePermissions";
import { P } from "@modules/workspace/domain/permissions";
import {
  EmailRule,
  listEmailRules,
  createEmailRule,
  updateEmailRule,
  deleteEmailRule,
  reorderEmailRules,
} from "../services/email-rule.service";
import { compactConditions, conditionsComplete, newSet, type RuleConditionSet } from "../domain/rule-conditions";
import { actionComplete, assignTargets, listValue, notificationSettingsOf, notifyTargets, statusesForRules, type NotifyTarget, type RuleAction } from "../domain/rule-actions";
import { automatedSendersConditions, automatedSendersRule, missingAutomatedSenders, withAutomatedSenders } from "../domain/automated-senders";
import RuleConditionsEditor from "../components/RuleConditionsEditor";
import RuleActionsEditor, { type RuleActionOptions } from "../components/RuleActionsEditor";
import RuleSummary from "../components/RuleSummary";
import { actionLabelKey, fieldLabelKey, operatorLabelKey } from "../components/rule-labels";
import { listCategories, listProjects } from "@modules/project/services/project.service";
import { listTicketStatuses } from "@modules/ticket-status/services/ticket-status.service";
import { ticketStatusLabel } from "@modules/ticket-status/domain/ticket-statuses";
import { listCustomFields } from "@modules/custom-field/services/custom-field.service";
import { listMailboxes, type MailboxDto } from "@modules/workspace/services/mailbox.service";
import { listDepartments } from "@modules/department/services/department.service";
import { listOrganizations } from "@modules/organization/services/organization.service";
import { listTags } from "@modules/tag/services/tag.service";
import type { StaffLookupItem } from "@modules/workspace/services/workspace.service";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
import useTableLayout from "@modules/app/modules/table-layout/hooks/useTableLayout";
import type { TableColumn } from "@modules/app/modules/table-layout/domain/table-layout";
import LayoutHeaderRow from "@modules/app/modules/table-layout/components/LayoutHeaderRow";
import ColumnHeader from "@modules/app/modules/ui/components/ColumnHeader/ColumnHeader";

const COLUMNS: TableColumn[] = [
  { key: "name", labelKey: "emailRules.name", hideable: false },
  { key: "conditions", labelKey: "emailRules.conditions" },
  { key: "actions", labelKey: "emailRules.actions" },
  { key: "status", labelKey: "admin.col.status", className: "w-[120px]" },
];
const PRIORITIES = ["low", "medium", "high", "critical"] as const;

const EMPTY_OPTIONS: RuleActionOptions = {
  organizations: [], departments: [], teams: [], categories: [], tags: [], priorities: [], statuses: [], projects: [], customFields: [],
};

type Translate = (key: any) => string;

/** A rule's conditions in one line, for the list. */
function conditionsText(sets: RuleConditionSet[], t: Translate): string {
  if (sets.length === 0) return t("emailRules.matchesEvery");
  const sentence = (set: RuleConditionSet) => set.allOf.map((line) => {
    const text = line.anyOf.map((c) => {
      const values = c.values.length > 3 ? `${c.values.slice(0, 3).join(", ")}… (+${c.values.length - 3})` : c.values.join(", ");
      return `${t(fieldLabelKey(c.field))} ${t(operatorLabelKey(c.operator))} "${values}"`;
    }).join(` ${t("emailRules.or")} `);
    return line.anyOf.length > 1 && set.allOf.length > 1 ? `(${text})` : text;
  }).join(` ${t("emailRules.and")} `);
  return sets.map(sentence).join(` · ${t("emailRules.or").toUpperCase()} · `);
}

function SortableRow({ rule, columns, t, actionText, mailboxes, canManage, onEdit, onToggle, onDelete }: {
  rule: EmailRule;
  /** The visible columns in the person's order, from the table layout. */
  columns: TableColumn[];
  t: Translate;
  actionText: (a: RuleAction) => string;
  mailboxes: MailboxDto[];
  canManage: boolean;
  onEdit: () => void;
  onToggle: () => void;
  onDelete: () => void;
}) {
  const { attributes, listeners, setNodeRef, transform, transition } = useSortable({ id: rule.id });
  const style = { transform: CSS.Transform.toString(transform), transition };

  return (
    <tr ref={setNodeRef} style={style} className="border-b border-border-row">
      <td className="px-2 py-3 w-8 cursor-grab" {...attributes} {...listeners}>
        <span className="text-muted">⠿</span>
      </td>
      {columns.map((col) => (
        <td key={col.key} className={clsx("px-4 py-3", col.className)}>
          {col.key === "name" && (
            <>
              <span className="text-sm font-body-semibold text-heading">{rule.name}</span>
              {mailboxes.length > 1 && (
                <p className="text-exs text-muted mt-0.5">
                  {rule.mailboxIds.length === 0
                    ? t("emailRules.allMailboxes")
                    : rule.mailboxIds.map((id) => mailboxes.find((m) => m.id === id)?.address ?? id).join(", ")}
                </p>
              )}
            </>
          )}
          {col.key === "conditions" && <span className="text-xs text-muted">{conditionsText(rule.conditions, t)}</span>}
          {col.key === "actions" && <span className="text-xs text-muted">{rule.actions.map(actionText).join(", ")}</span>}
          {col.key === "status" && (
            <div className="flex flex-wrap gap-1">
              <StatusBadge label={rule.isActive ? t("emailRules.active") : t("emailRules.inactive")} color={rule.isActive ? "green" : "gray"} size="xs" />
              {rule.stopProcessing && !rule.actions.some((a) => a.type === "reject") && (
                <span title={t("emailRules.stopHereHint")}><StatusBadge label={t("emailRules.stopsHere")} color="yellow" size="xs" /></span>
              )}
            </div>
          )}
        </td>
      ))}
      {/* Always present: the header's last cell holds the columns button */}
      <td className="px-2 py-3">
        {canManage && (
          <ActionMenu label={t("common.moreActions")} items={[
            { label: t("ticketDetail.edit"), onClick: onEdit },
            { label: rule.isActive ? t("emailRules.disable") : t("emailRules.enable"), onClick: onToggle },
            { label: t("members.remove"), onClick: onDelete, danger: true },
          ]} />
        )}
      </td>
    </tr>
  );
}

interface FormState {
  name: string;
  conditions: RuleConditionSet[];
  actions: RuleAction[];
  mailboxIds: string[];
  stopProcessing: boolean;
}

const emptyForm = (): FormState => ({ name: "", conditions: [newSet()], actions: [{ type: "set-organization" }], mailboxIds: [], stopProcessing: false });

export default function WorkspaceEmailRulesPage() {
  const workspaceSlug = useWorkspaceSlug();
  const { t, tEnum, lang } = useTranslation();
  const { can } = usePermissions(workspaceSlug);
  const hidden = useHiddenNotices(workspaceSlug);
  const canManage = can(P.WORKSPACE_SETTINGS_MANAGE);
  const [rules, setRules] = useState<EmailRule[]>([]);
  const [mailboxes, setMailboxes] = useState<MailboxDto[]>([]);
  const [options, setOptions] = useState<RuleActionOptions>(EMPTY_OPTIONS);
  // The people the rules point at, by id: from the list, and each one picked in the editor
  const [people, setPeople] = useState<Record<string, StaffLookupItem>>({});
  const personPicked = (p: StaffLookupItem) => setPeople((known) => ({ ...known, [p.userId]: p }));
  const [loading, setLoading] = useState(true);
  // The server refused the rules to this person (403): no use trying again
  const [denied, setDenied] = useState(false);
  const [loadFailed, setLoadFailed] = useState(false);
  const [showForm, setShowForm] = useState(false);
  const [editingRule, setEditingRule] = useState<EmailRule | null>(null);
  const [deleteId, setDeleteId] = useState<string | null>(null);
  const [form, setForm] = useState<FormState>(emptyForm);
  const [original, setOriginal] = useState<FormState>(emptyForm);
  const [saving, setSaving] = useState(false);
  /** Set when a save is refused for an action without its value, so the editor marks it. */
  const [markIncomplete, setMarkIncomplete] = useState(false);
  const [markNoActions, setMarkNoActions] = useState(false);
  const [showDiscard, setShowDiscard] = useState(false);

  const isDirty = JSON.stringify(form) !== JSON.stringify(original);
  const sensors = useSensors(useSensor(PointerSensor));
  const table = useTableLayout("workspace.email-rules", COLUMNS);

  const fetchRules = () => {
    if (!workspaceSlug) return;
    setLoading(true);
    listEmailRules(workspaceSlug)
      .then((list) => { setRules(list.rules); setPeople((known) => ({ ...known, ...list.people })); setDenied(false); setLoadFailed(false); })
      // Not an empty list: the page says why it has none
      .catch((err) => {
        if (isPermissionDenied(err)) setDenied(true);
        else setLoadFailed(true);
      })
      .finally(() => setLoading(false));
  };

  useEffect(() => {
    fetchRules();
    if (!workspaceSlug) return;
    listMailboxes(workspaceSlug).then(setMailboxes).catch(() => {});
    // What the actions can point at; a list that fails to load just offers nothing
    Promise.all([
      listOrganizations(workspaceSlug, { silent: true }).catch(() => []),
      listDepartments(workspaceSlug, { silent: true }).catch(() => []),
      listCategories(workspaceSlug, undefined, { lang, silent: true }).catch(() => []),
      listTags(workspaceSlug, { silent: true }).catch(() => []),
      listTicketStatuses(workspaceSlug).catch(() => []),
      listProjects(workspaceSlug, { silent: true }).catch(() => []),
      listCustomFields(workspaceSlug).catch(() => []),
      listTeams(workspaceSlug, { silent: true }).catch(() => []),
    ]).then(([organizations, departments, categories, tags, statuses, projects, customFields, teams]) => {
      setOptions({
        organizations: organizations.map((o) => ({ id: o.id, name: o.reference ? `${o.name} (${o.reference})` : o.name })),
        departments: departments.map((d) => ({ id: d.id, name: d.name })),
        teams: teams.map((team) => ({ id: team.id, name: team.name, agentCount: team.agentCount })),
        categories: categories.map((c) => ({ id: c.id, name: nameIn(c, lang) })),
        tags: tags.map((tag) => ({ id: tag.id, name: tag.name })),
        priorities: PRIORITIES.map((p) => ({ id: p, name: tEnum("priority", p) })),
        statuses: statusesForRules(statuses).map((s) => ({ id: s.id, name: ticketStatusLabel(s, t as (key: string) => string, lang), behaviour: s.behaviour, isActive: s.isActive })),
        projects: projects.map((p) => ({ id: p.id, name: p.name })),
        customFields: customFields.map((f) => ({ id: f.id, name: f.name, type: f.type, options: f.options ?? [] })),
      });
    });
  }, [workspaceSlug, lang]);

  /** An action as the list shows it, with the name of what it points at. */
  const actionText = (a: RuleAction) => {
    const label = t(actionLabelKey(a.type));
    if (a.type === "set-custom-field") {
      const field = options.customFields.find((f) => f.id === a.fieldId);
      if (!field) return `${label}: ${t("emailRules.notFound").replace("{value}", a.fieldId ?? "")}`;
      const shown = field.type === "checkbox" ? t(a.value === "true" ? "emailRules.yes" : "emailRules.no") : listValue(a.value).join(", ") || a.value;
      return `${label}: ${field.name} = ${shown ?? ""}`;
    }
    if (a.type === "do-not-email") return label;
    if (a.type === "notifications") {
      const settings = notificationSettingsOf(a);
      const customers = noticeChoiceSummary(withoutNoticeEvents(settings.customer, hidden.customer, CUSTOMER_NOTICE_KINDS), CUSTOMER_NOTICE_KINDS.filter((k) => !hidden.customer.includes(k)), CUSTOMER_NOTICE_WAYS, (k) => t(`customerNotices.kind.${k}` as any), (w) => t(`noticeChoice.way.${w}` as any), t);
      const agents = noticeChoiceSummary(withoutNoticeEvents(settings.team, hidden.team, TEAM_NOTICE_EVENTS), TEAM_NOTICE_EVENTS.filter((e) => !hidden.team.includes(e)), TEAM_NOTICE_WAYS, (e) => t(`noticeChoice.teamEvent.${e}` as any), (w) => t(`noticeChoice.way.${w}` as any), t);
      return `${label}: ${t("emailRules.notificationsCustomers")} · ${customers}; ${t("emailRules.notificationsAgents")} · ${agents}`;
    }
    if (!a.value) return label;
    const pick = (list: { id: string; name: string }[], id: string) => list.find((o) => o.id === id)?.name ?? t("emailRules.notFound").replace("{value}", id);
    const person = (id: string) => {
      const p = people[id];
      return p ? `${p.firstName} ${p.lastName}`.trim() || p.email : t("emailRules.notFound").replace("{value}", id);
    };
    const who = (target: NotifyTarget) => target.kind === "user" ? person(target.id)
      : target.kind === "team" ? t("emailRules.notifyTeamNamed").replace("{name}", pick(options.teams, target.id))
      : t("emailRules.notifyDepartment").replace("{name}", pick(options.departments, target.id));
    switch (a.type) {
      case "set-status": return `${label}: ${pick(options.statuses, a.value)}`;
      case "set-project": return `${label}: ${pick(options.projects, a.value)}`;
      case "add-participants": return `${label}: ${listValue(a.value).map(person).join(", ")}`;
      case "notify": return `${label}: ${notifyTargets(a.value).map(who).join(", ")}`;
      case "set-organization": return `${label}: ${pick(options.organizations, a.value)}`;
      case "set-department": return `${label}: ${pick(options.departments, a.value)}`;
      case "assign-to": return `${label}: ${assignTargets(a.value).map(who).join(", ")}`;
      case "set-category": return `${label}: ${pick(options.categories, a.value)}`;
      case "set-priority": return `${label}: ${pick(options.priorities, a.value)}`;
      case "add-tags": return `${label}: ${a.value.split(",").map((id) => pick(options.tags, id)).join(", ")}`;
      default: return label;
    }
  };

  const openForm = (rule: EmailRule | null) => {
    const state = rule
      ? { name: rule.name, conditions: rule.conditions.length > 0 ? rule.conditions : [newSet()], actions: [...rule.actions], mailboxIds: [...rule.mailboxIds], stopProcessing: rule.stopProcessing }
      : emptyForm();
    setForm(state);
    setOriginal(state);
    setEditingRule(rule);
    setMarkIncomplete(false);
    setMarkNoActions(false);
    setShowForm(true);
  };

  const closeForm = () => {
    setShowForm(false);
    setEditingRule(null);
  };

  const handleClose = () => (isDirty ? setShowDiscard(true) : closeForm());

  /** The rules that run before this one: the ones above it, or all of them for a new rule (it goes last). */
  const rulesAbove = useMemo(() => {
    if (!editingRule) return rules;
    return rules.slice(0, rules.findIndex((r) => r.id === editingRule.id));
  }, [rules, editingRule]);

  const handleSave = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!workspaceSlug) return;
    if (!conditionsComplete(form.conditions)) {
      toast.error(t("emailRules.needsValues"));
      return;
    }
    // An action left half chosen is never dropped silently: the rule is not saved and the row says what is missing
    const missing = form.actions.find((a) => !actionComplete(a));
    if (missing) {
      setMarkIncomplete(true);
      toast.error(t("emailRules.actionNeedsValue").replace("{action}", t(actionLabelKey(missing.type))));
      return;
    }
    // A rule that does nothing would look like one that works: the server refuses it too
    if (form.actions.length === 0) {
      setMarkNoActions(true);
      toast.error(t("emailRules.noActions"));
      return;
    }
    const actions = form.actions;
    const data = { name: form.name, mailboxIds: form.mailboxIds, conditions: compactConditions(form.conditions), actions, stopProcessing: form.stopProcessing };
    setSaving(true);
    try {
      if (editingRule) {
        await updateEmailRule(workspaceSlug, editingRule.id, data);
        toast.success(t("emailRules.updated"));
      } else {
        await createEmailRule(workspaceSlug, data);
        toast.success(t("emailRules.created"));
      }
      closeForm();
      fetchRules();
    } catch (err) {
      toast.error(failedText("emailRules.saveError", err));
    } finally {
      setSaving(false);
    }
  };

  /** A failure toast with the reason the server gave (a limit, a value it refused, a rule gone), not just "failed". */
  const failedText = (key: "emailRules.saveError" | "emailRules.toggleError" | "emailRules.deleteError", err: unknown) => {
    const e = err as Partial<HttpResponseError> | undefined;
    const reason = typeof e?.message === "string" && e.message && e.status !== undefined && e.status < 500 ? e.message : null;
    return reason ? `${t(key)}: ${reason}` : t(key);
  };

  const handleToggle = async (rule: EmailRule) => {
    if (!workspaceSlug) return;
    try {
      await updateEmailRule(workspaceSlug, rule.id, { isActive: !rule.isActive });
    } catch (err) {
      toast.error(failedText("emailRules.toggleError", err));
    }
    // Reloaded either way: the switch shows what the server has
    fetchRules();
  };

  const handleDelete = async () => {
    if (!workspaceSlug || !deleteId) return;
    try {
      await deleteEmailRule(workspaceSlug, deleteId);
      toast.success(t("emailRules.deleted"));
    } catch (err) {
      toast.error(failedText("emailRules.deleteError", err));
    }
    setDeleteId(null);
    fetchRules();
  };

  const handleDragEnd = async (event: any) => {
    if (!workspaceSlug) return;
    const { active, over } = event;
    if (!over || active.id === over.id) return;
    const oldIndex = rules.findIndex((r) => r.id === active.id);
    const newIndex = rules.findIndex((r) => r.id === over.id);
    const reordered = [...rules];
    const [moved] = reordered.splice(oldIndex, 1);
    reordered.splice(newIndex, 0, moved);
    setRules(reordered);
    await reorderEmailRules(workspaceSlug, reordered.map((r) => r.id));
  };

  // The automated senders no rule rejects or stops emailing yet
  const missingSenders = missingAutomatedSenders(rules);

  /**
   * Automated senders still get a ticket (a bounce can matter), but nobody writes back to them:
   * the rule never emails them. An existing rule of the same name is extended; reject rules stay as they are.
   */
  const handleAddSuggested = async () => {
    if (!workspaceSlug || missingSenders.length === 0) return;
    const name = t("emailRules.automatedSenders");
    const existing = automatedSendersRule(rules, name);
    if (existing) {
      await updateEmailRule(workspaceSlug, existing.id, { conditions: withAutomatedSenders(existing.conditions, missingSenders) });
    } else {
      await createEmailRule(workspaceSlug, { name, conditions: automatedSendersConditions(missingSenders), actions: [{ type: "do-not-email", value: "sender" }] });
    }
    toast.success(t("emailRules.suggestedAdded"));
    fetchRules();
  };

  const section = (label: string, hint?: string) => (
    <div className="flex items-baseline gap-2 mb-2 mt-5">
      <p className="text-xs font-body-semibold text-subtle uppercase">{label}</p>
      {hint && <p className="text-xs text-muted">— {hint}</p>}
    </div>
  );

  return (
    <div className="w-full">
      <div className="flex items-center justify-between mb-2">
        <h2 className="text-lg font-body-bold text-heading">{t("emailRules.title")}</h2>
        {canManage && !denied && !loadFailed && (
          <div className="flex items-center gap-2">
            {missingSenders.length > 0 && (
              <Button size="sm" color="light" onClick={handleAddSuggested}>{t("emailRules.addSuggested")}</Button>
            )}
            <Button size="sm" onClick={() => openForm(null)}>{t("emailRules.new")}</Button>
          </div>
        )}
      </div>
      {!denied && <p className="text-sm text-muted mb-4 max-w-3xl">{t("emailRules.runOrder")}</p>}

      {loading ? (
        <div className="flex justify-center py-12"><Spinner width={24} /></div>
      ) : denied ? (
        <NoPermission message={t("emailRules.noPermission")} />
      ) : loadFailed ? (
        <LoadError message={t("emailRules.loadError")} onRetry={fetchRules} />
      ) : rules.length === 0 ? (
        <EmptyState bordered icon="emailRules" title={t("emptyState.emailRules.title")} description={t("emptyState.emailRules.description")} />
      ) : (
        <div className="bg-surface border border-border-card rounded-lg overflow-x-auto">
          <table ref={table.tableRef} style={table.tableStyle} className={clsx("w-full", table.tableClassName)}>
            <thead>
              <LayoutHeaderRow layout={table} labelOf={(col) => t(col.labelKey)} before={<th className="px-2 py-3 w-8" />}>
                {(col) => (
                  <ColumnHeader key={col.key} layout={table.headerProps(col.key)} className={col.className}>
                    {t(col.labelKey)}
                  </ColumnHeader>
                )}
              </LayoutHeaderRow>
            </thead>
            {/* Rows reorder in their own DndContext, apart from the header's column one; its hidden texts go to the body, a <div> cannot sit in a <table> */}
            <DndContext sensors={sensors} collisionDetection={closestCenter} onDragEnd={handleDragEnd} accessibility={{ container: document.body }}>
              <SortableContext items={rules.map((r) => r.id)} strategy={verticalListSortingStrategy}>
                <tbody>
                  {rules.map((rule) => (
                    <SortableRow
                      key={rule.id}
                      rule={rule}
                      columns={table.columns}
                      t={t}
                      actionText={actionText}
                      mailboxes={mailboxes}
                      canManage={canManage}
                      onEdit={() => openForm(rule)}
                      onToggle={() => handleToggle(rule)}
                      onDelete={() => setDeleteId(rule.id)}
                    />
                  ))}
                </tbody>
              </SortableContext>
            </DndContext>
          </table>
        </div>
      )}

      {showForm && (
        <Sheet closeLabel={t("common.close")} onClose={handleClose} size="lg">
          <h3 className="text-lg font-body-bold text-heading mb-4">
            {editingRule ? t("emailRules.edit") : t("emailRules.new")}
          </h3>
          <form onSubmit={handleSave}>
            <FormInput label={t("emailRules.name")}>
              <Input value={form.name} onChange={(name) => setForm((f) => ({ ...f, name }))} required />
            </FormInput>

            {mailboxes.length > 1 && (
              <div className="mt-4">
                <p className="text-xs font-body-semibold text-subtle uppercase mb-1">{t("emailRules.mailboxes")}</p>
                <p className="text-xs text-muted mb-2">{t("emailRules.mailboxesHint")}</p>
                <div className="flex flex-wrap gap-2">
                  {mailboxes.map((mb) => {
                    const selected = form.mailboxIds.includes(mb.id);
                    return (
                      <button
                        key={mb.id}
                        type="button"
                        onClick={() => setForm((f) => ({ ...f, mailboxIds: selected ? f.mailboxIds.filter((id) => id !== mb.id) : [...f.mailboxIds, mb.id] }))}
                        className={`text-xs px-3 py-1.5 rounded-full border cursor-pointer transition-colors ${
                          selected ? "bg-primary-50 border-primary-300 text-primary-700" : "bg-surface border-border-card text-muted hover:border-primary-200"
                        }`}
                      >
                        {mb.address}
                      </button>
                    );
                  })}
                </div>
              </div>
            )}

            {section(t("emailRules.conditions"))}
            <RuleConditionsEditor sets={form.conditions} onChange={(conditions) => setForm((f) => ({ ...f, conditions }))} />
            <RuleSummary sets={compactConditions(form.conditions).length > 0 ? form.conditions : []} />

            {section(t("emailRules.actions"), t("emailRules.actionsIntro"))}
            <RuleActionsEditor
              actions={form.actions}
              onChange={(actions) => setForm((f) => ({ ...f, actions }))}
              options={options}
              workspaceSlug={workspaceSlug!}
              people={people}
              onPersonPicked={personPicked}
              rulesAbove={rulesAbove}
              markIncomplete={markIncomplete}
              markEmpty={markNoActions}
            />

            {!form.actions.some((a) => a.type === "reject") && (
              <div className="flex items-start gap-3 mt-5 pt-4 border-t border-border-row">
                <Switch checked={form.stopProcessing} onChange={(stopProcessing) => setForm((f) => ({ ...f, stopProcessing }))} labelledBy="rule-stop-label" describedBy="rule-stop-hint" />
                <div>
                  <p id="rule-stop-label" className="text-sm font-body-semibold text-body">{t("emailRules.stopHere")}</p>
                  <p id="rule-stop-hint" className="text-xs text-muted">{t("emailRules.stopHereHint")}</p>
                </div>
              </div>
            )}

            <div className="flex gap-2 justify-end mt-6">
              <Button type="button" size="sm" color="light" onClick={handleClose}>{t("admin.cancel")}</Button>
              <Button type="submit" size="sm" loading={saving}>{t("members.save")}</Button>
            </div>
          </form>
        </Sheet>
      )}

      {deleteId && (
        <ConfirmModal
          title={t("emailRules.deleteTitle")}
          message={t("emailRules.deleteMessage")}
          confirmLabel={t("members.remove")}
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
          onConfirm={() => { setShowDiscard(false); closeForm(); }}
          onCancel={() => setShowDiscard(false)}
        />
      )}
    </div>
  );
}
