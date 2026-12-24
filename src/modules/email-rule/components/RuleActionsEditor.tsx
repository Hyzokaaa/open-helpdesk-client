import { ReactNode, useEffect, useId, useRef, useState } from "react";
import clsx from "clsx";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Input from "@modules/app/modules/ui/components/Input/Input";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { CustomFieldDefinition } from "@modules/custom-field/domain/custom-field-types";
import {
  ACTION_TYPES,
  MAX_COMMENT_TEXT,
  ONCE_PER_RULE,
  keepsNewTicketFromTeam, silencesTeam,
  startFields,
  withNotifications,
  actionComplete,
  leavesUnassigned,
  listValue,
  assignItem,
  assignTargets,
  notifyItem,
  notifyTargets,
  overwriteWarnings,
  setsSingleValue,
  type OverwriteWarning,
  resolvesTicket,
  type RuleAction,
  type RuleActionType,
  type RuleWithActions,
} from "../domain/rule-actions";
import { RowIconButton, TrashIcon, WarningIcon } from "./RuleIcons";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import StaffLookupField from "@modules/workspace/components/StaffLookupField";
import PersonLookupField from "@modules/workspace/components/PersonLookupField";
import type { StaffLookupItem } from "@modules/workspace/services/workspace.service";
import NotifyLookupField from "./NotifyLookupField";
import { actionLabelKey } from "./rule-labels";
import NotificationsActionField from "./NotificationsActionField";

import useWorkspaceFeatures from "@modules/workspace/hooks/useWorkspaceFeatures";
import Textarea from "@modules/app/modules/ui/components/Textarea/Textarea";
export interface RuleOption {
  id: string;
  name: string;
  /** Teams only: how many of the staff are in it (none: it cannot be assigned or told) */
  agentCount?: number;
}

/** A status a rule can put a ticket in, with what it does. */
export interface RuleStatusOption extends RuleOption {
  behaviour: string;
  isActive: boolean;
}

/** A custom field a rule can fill, with what kind of value it takes. */
export interface RuleFieldOption extends RuleOption {
  type: CustomFieldDefinition["type"];
  options: string[];
}

/** What the actions can point at, loaded by the page. */
export interface RuleActionOptions {
  organizations: RuleOption[];
  departments: RuleOption[];
  teams: RuleOption[];
  categories: RuleOption[];
  tags: RuleOption[];
  priorities: RuleOption[];
  /** Only the ones a rule may set: active and not "done". */
  statuses: RuleStatusOption[];
  projects: RuleOption[];
  customFields: RuleFieldOption[];
}

interface Props {
  actions: RuleAction[];
  onChange: (actions: RuleAction[]) => void;
  options: RuleActionOptions;
  workspaceSlug: string;
  /** The people the actions point at, by id: from the rules list, and each one picked here. */
  people: Record<string, StaffLookupItem>;
  /** Somebody picked in a search: their name is kept for the chips and the rules list. */
  onPersonPicked: (person: StaffLookupItem) => void;
  /** The workspace's rules above this one, in order, to warn about what this rule overwrites. */
  rulesAbove: RuleWithActions[];
  /** After a save was refused: actions still missing their value are marked. */
  markIncomplete?: boolean;
  /** After a save was refused because the rule has no actions at all. */
  markEmpty?: boolean;
}

const OPTIONS_BY_TYPE: Partial<Record<RuleActionType, keyof RuleActionOptions>> = {
  "set-organization": "organizations",
  "set-department": "departments",
  "set-category": "categories",
  "set-priority": "priorities",
  "set-status": "statuses",
  "set-project": "projects",
};

const AMBER_NOTE = "mt-1 ml-1 mr-10 flex items-start gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-2 py-1 text-xs text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300";

/** Same look as the other inputs, for the kinds the shared Input does not offer (number, date). */
const NATIVE_INPUT = "w-full bg-surface rounded-input border-input transition-all duration-200 outline-none shadow-input text-body border-input-effect px-3 py-1 text-sm";

/** The actions of a rule, with a searchable choice for each value and a warning wherever one may overwrite another. */
export default function RuleActionsEditor({ actions, onChange, options, workspaceSlug, people, onPersonPicked, rulesAbove, markIncomplete = false, markEmpty = false }: Props) {
  const { t } = useTranslation();
  const warnings = overwriteWarnings(actions, rulesAbove);
  const customFieldsAvailable = useWorkspaceFeatures(workspaceSlug).has("custom-fields");
  const errorId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
  // A search box that added somebody starts over, empty and focused, for the next one
  const [picks, setPicks] = useState(0);
  const [refocusPicker, setRefocusPicker] = useState<number | null>(null);
  const pickedIn = (index: number) => { setPicks((n) => n + 1); setRefocusPicker(index); };
  // What to focus once the list re-renders: the button pressed has gone with its row or chip
  const focusNext = useRef<(() => HTMLElement | null | undefined) | null>(null);

  useEffect(() => {
    const target = focusNext.current;
    if (!target) return;
    focusNext.current = null;
    (target() ?? addButton.current)?.focus();
  }, [actions]);

  const rowButtons = (role: string) => Array.from(listRef.current?.querySelectorAll<HTMLElement>(`[data-row-button="${role}"]`) ?? []);

  /** Removes an action and focuses the next one's remove button, else the previous one's, else "Add action". */
  const removeAction = (index: number) => {
    focusNext.current = () => { const left = rowButtons("remove-action"); return left[Math.min(index, left.length - 1)]; };
    onChange(actions.filter((_, i) => i !== index));
  };

  /** After a chip goes, the next chip of the same action, else its previous one, else its "Choose" control. */
  const focusAfterChip = (actionIndex: number, chipIndex: number) => {
    focusNext.current = () => {
      const row = listRef.current?.querySelectorAll<HTMLElement>("[data-action-row]")[actionIndex];
      const chips = Array.from(row?.querySelectorAll<HTMLElement>("[data-chip-remove]") ?? []);
      return chips[Math.min(chipIndex, chips.length - 1)] ?? row?.querySelector<HTMLElement>("[data-chip-picker] input, [data-chip-picker] button");
    };
  };

  const update = (index: number, patch: Partial<RuleAction>) => onChange(actions.map((a, i) => {
    if (i !== index) return a;
    const next = { ...a, ...patch };
    // "Counts in the reports" and "tell the team" only mean something while the status resolves the ticket
    if (!resolvesTicket(next, options.statuses)) {
      delete next.countInMetrics;
      delete next.notifyTeam;
    }
    return next;
  }));

  const warningText = (w: OverwriteWarning) =>
    w.kind === "earlier-in-rule"
      ? t("emailRules.warnEarlierInRule")
      : t(w.aboveStops ? "emailRules.warnRuleAboveStops" : "emailRules.warnRuleAbove").replace("{rule}", w.ruleName);

  const notFound = (id: string) => t("emailRules.notFound").replace("{value}", id);
  // The selects of a row have no visible label: their names say which action they belong to
  const valueName = (index: number) => t("emailRules.actionValue").replace("{n}", String(index + 1));

  /** The action types this row can take: lists, reject, notifications and do-not-email only once per rule. */
  const typesFor = (index: number) => ACTION_TYPES.filter((type) =>
    // Not offered without custom fields; a rule that has one already keeps it
    (type !== "set-custom-field" || customFieldsAvailable || actions[index].type === type) && (!ONCE_PER_RULE.includes(type) || !actions.some((a, i) => i !== index && a.type === type)));

  const typeLabel = (type: RuleActionType, index: number) => {
    const label = t(actionLabelKey(type));
    // Two custom field actions overwrite each other only on the same field: that one warns below
    const used = setsSingleValue(type) && type !== "set-custom-field" && actions.some((a, i) => i !== index && a.type === type);
    return used ? `${label} · ${t("emailRules.alreadyInRule")}` : label;
  };

  const personName = (id: string) => {
    const p = people[id];
    return p ? `${p.firstName} ${p.lastName}`.trim() || p.email : notFound(id);
  };

  /** Chips for what is chosen, and a searchable choice to add one more. */
  const multiPick = (chosen: string[], list: RuleOption[], onPick: (ids: string[]) => void, actionIndex: number) =>
    chips(chosen, (id) => list.find((o) => o.id === id)?.name ?? notFound(id), onPick, actionIndex, (
      <Select
        options={list.filter((o) => !chosen.includes(o.id))}
        label={(o) => o.name}
        value={() => false}
        onChange={(o) => onPick([...chosen, o.id])}
        ariaLabel={valueName(actionIndex)}
        placeholder={t("emailRules.choose")}
        searchable
        size="sm"
      />
    ));

  /** Chips for what is chosen, each removable, and the control that adds one more. */
  const chips = (chosen: string[], name: (id: string) => string, onPick: (ids: string[]) => void, actionIndex: number, picker: ReactNode) => {
    return (
      <div className="flex-1 min-w-0 flex flex-wrap items-center gap-1">
        {chosen.map((id, chipIndex) => (
          <span key={id} className="inline-flex items-center gap-1 pl-2 pr-0.5 py-0.5 rounded bg-surface-hover border border-border-card text-xs text-body">
            {name(id)}
            <button
              type="button"
              data-chip-remove
              onClick={() => { focusAfterChip(actionIndex, chipIndex); onPick(chosen.filter((c) => c !== id)); }}
              aria-label={t("emailRules.removeValue").replace("{value}", name(id))}
              className="inline-flex items-center justify-center min-w-6 min-h-6 rounded text-subtle hover:text-red-600 hover:bg-surface-active cursor-pointer"
            >
              <span aria-hidden="true">×</span>
            </button>
          </span>
        ))}
        <div className="flex-1 min-w-[10rem]" data-chip-picker>
          {picker}
        </div>
      </div>
    );
  };

  const singlePick = (list: RuleOption[], value: string | undefined, onPick: (id: string) => void, ariaLabel: string, placeholder = t("emailRules.choose")) => {
    const missing = value && !list.some((o) => o.id === value);
    return (
      <Select
        options={list}
        label={(o) => o.name}
        value={(o) => o.id === value}
        onChange={(o) => onPick(o.id)}
        ariaLabel={ariaLabel}
        placeholder={missing ? notFound(value ?? "") : placeholder}
        searchable
        size="sm"
      />
    );
  };

  /** Who an action tells or assigns to, by name: a person, a team, or a department (which tells everyone in it). */
  const notifyName = (item: string) => {
    const [target] = notifyTargets(item);
    if (!target) return notFound(item);
    if (target.kind === "user") return personName(target.id);
    const group = (target.kind === "team" ? options.teams : options.departments).find((g) => g.id === target.id);
    return group ? t(target.kind === "team" ? "emailRules.notifyTeamNamed" : "emailRules.notifyDepartment").replace("{name}", group.name) : notFound(target.id);
  };

  /** The value input for the chosen custom field, by the kind of value it takes. */
  const fieldValue = (field: RuleFieldOption, action: RuleAction, index: number) => {
    const set = (value: string) => update(index, { value });
    switch (field.type) {
      case "number":
        return <input type="number" className={NATIVE_INPUT} value={action.value ?? ""} onChange={(e) => set(e.target.value)} aria-label={field.name} />;
      case "date":
        return <input type="date" className={NATIVE_INPUT} value={action.value ?? ""} onChange={(e) => set(e.target.value)} aria-label={field.name} />;
      case "select":
        return singlePick(field.options.map((o) => ({ id: o, name: o })), action.value, set, valueName(index));
      case "multi-select":
        return multiPick(listValue(action.value), field.options.map((o) => ({ id: o, name: o })), (ids) => set(ids.join(",")), index);
      case "checkbox":
        return singlePick([{ id: "true", name: t("emailRules.yes") }, { id: "false", name: t("emailRules.no") }], action.value, set, valueName(index));
      default:
        return <Input value={action.value ?? ""} onChange={set} placeholder={field.name} />;
    }
  };

  const valueControl = (action: RuleAction, index: number) => {
    switch (action.type) {
      case "reject":
      case "do-not-email":
        return <div className="flex-1" />;
      case "add-comment":
        return (
          <div className="flex-1 min-w-0">
            <Textarea
              value={action.value ?? ""}
              onChange={(text) => update(index, { value: text })}
              placeholder={t("emailRules.commentPlaceholder")}
              ariaLabel={valueName(index)}
              maxLength={MAX_COMMENT_TEXT}
              height={80}
            />
          </div>
        );
      case "notifications":
        return (
          <NotificationsActionField
            workspaceSlug={workspaceSlug}
            action={action}
            onChange={(settings) => update(index, { ...withNotifications(action, settings), value: undefined })}
            ariaLabel={valueName(index)}
          />
        );
      case "add-tags":
        return multiPick(listValue(action.value), options.tags, (ids) => update(index, { value: ids.join(",") }), index);
      case "assign-to": {
        // Agents and teams, as many as needed: the ticket is born assigned to all of them
        const chosen = assignTargets(action.value);
        const set = (items: string[]) => update(index, { value: items.join(",") || undefined });
        return chips(chosen.map(assignItem), (item) => notifyName(notifyItem(assignTargets(item)[0])), set, index, (
          <NotifyLookupField
            key={`pick-${picks}`}
            workspaceSlug={workspaceSlug}
            teams={options.teams}
            excludeIds={chosen.map(notifyItem)}
            onPick={(c) => {
              if (c.kind === "user") onPersonPicked(c.person);
              set([...chosen, c.kind === "user" ? { kind: c.kind, id: c.person.userId } : { kind: c.kind, id: c.id }].map(assignItem));
              pickedIn(index);
            }}
            placeholder={t("emailRules.choose")}
            ariaLabel={valueName(index)}
            autoFocus={refocusPicker === index}
          />
        ));
      }
      case "add-participants": {
        const chosen = listValue(action.value);
        const set = (ids: string[]) => update(index, { value: ids.join(",") });
        return chips(chosen, personName, set, index, (
          <PersonLookupField
            key={`pick-${picks}`}
            workspaceSlug={workspaceSlug}
            value={null}
            onChange={(p) => { if (!p) return; onPersonPicked(p); set([...chosen, p.userId]); pickedIn(index); }}
            excludeIds={chosen}
            placeholder={t("emailRules.choose")}
            ariaLabel={valueName(index)}
            autoFocus={refocusPicker === index}
          />
        ));
      }
      case "notify": {
        const chosen = notifyTargets(action.value).map(notifyItem);
        const set = (ids: string[]) => update(index, { value: ids.join(",") });
        return chips(chosen, notifyName, set, index, (
          <NotifyLookupField
            key={`pick-${picks}`}
            workspaceSlug={workspaceSlug}
            teams={options.teams}
            departments={options.departments}
            excludeIds={chosen}
            onPick={(c) => {
              if (c.kind === "user") onPersonPicked(c.person);
              set([...chosen, notifyItem(c.kind === "user" ? { kind: "user", id: c.person.userId } : { kind: c.kind, id: c.id })]);
              pickedIn(index);
            }}
            placeholder={t("emailRules.choose")}
            ariaLabel={valueName(index)}
            autoFocus={refocusPicker === index}
          />
        ));
      }
      case "set-custom-field": {
        const field = options.customFields.find((f) => f.id === action.fieldId);
        return (
          <div className="flex-1 min-w-0 flex items-start gap-2">
            <div className="w-48 shrink-0">
              {/* Another field takes another kind of value: what was typed for the old one goes */}
              {singlePick(options.customFields, action.fieldId, (fieldId) => update(index, { fieldId, value: undefined }), t("emailRules.actionField").replace("{n}", String(index + 1)), t("emailRules.chooseField"))}
            </div>
            {field && <div className="flex-1 min-w-0">{fieldValue(field, action, index)}</div>}
          </div>
        );
      }
      default:
        return (
          <div className="flex-1 min-w-0">
            {singlePick(options[OPTIONS_BY_TYPE[action.type] ?? "organizations"] as RuleOption[], action.value, (value) => update(index, { value }), valueName(index))}
          </div>
        );
    }
  };

  /** What the action does that is worth saying under it, beyond its name. */
  const hint = (action: RuleAction) => {
    const type = action.type;
    if (type === "set-custom-field" && !customFieldsAvailable) return t("emailRules.customFieldSkipped");
    if (type === "notify") return t("emailRules.notifyHint");
    if (type === "add-comment") return t("emailRules.commentHint");
    if (type === "do-not-email") return t("emailRules.doNotEmailHint");
    if (type === "notifications") return t("emailRules.notificationsHint");
    if (type === "add-participants") return t("emailRules.participantsHint");
    return null;
  };

  return (
    <div ref={listRef} className="space-y-2">
      {actions.map((action, index) => {
        const warning = warnings[index];
        const help = hint(action);
        const incomplete = markIncomplete && !actionComplete(action);
        const rowErrorId = `${errorId}-${index}`;
        return (
          <div key={index} data-action-row>
            {/* The row's controls are shared ones without an error state: the row, as a group, carries it */}
            <div
              role="group"
              aria-label={t(actionLabelKey(action.type))}
              aria-invalid={incomplete || undefined}
              aria-describedby={incomplete ? rowErrorId : undefined}
              className={clsx("flex items-start gap-2", incomplete && "rounded-md ring-1 ring-red-400 ring-offset-2 ring-offset-surface")}
            >
              <div className="w-56 shrink-0">
                <Select
                  options={typesFor(index)}
                  label={(type) => typeLabel(type, index)}
                  value={(type) => type === action.type}
                  onChange={(type) => update(index, { type, ...startFields(type) })}
                  ariaLabel={t("emailRules.actionNumber").replace("{n}", String(index + 1))}
                  searchable={false}
                  size="sm"
                />
              </div>
              {valueControl(action, index)}
              <RowIconButton label={t("emailRules.removeAction")} marker="remove-action" onClick={() => removeAction(index)}>
                <TrashIcon />
              </RowIconButton>
            </div>
            {help && <p className="mt-1 ml-1 mr-10 text-xs text-muted">{help}</p>}
            {warning && (
              <p className={AMBER_NOTE}>
                <WarningIcon className="w-3.5 h-3.5 mt-px shrink-0" />
                {warningText(warning)}
              </p>
            )}
            {resolvesTicket(action, options.statuses) && (
              <Checkbox
                className="mt-1.5 ml-1 mr-10"
                checked={action.countInMetrics === true}
                onChange={(checked) => update(index, { countInMetrics: checked || undefined })}
                label={t("emailRules.countInMetrics")}
                hint={t("emailRules.countInMetricsHint")}
              />
            )}
            {resolvesTicket(action, options.statuses) && (
              <Checkbox
                className="mt-1.5 ml-1 mr-10"
                checked={action.notifyTeam === true}
                onChange={(checked) => update(index, { notifyTeam: checked || undefined })}
                label={t("emailRules.notifyTeamResolved")}
                hint={t("emailRules.notifyTeamResolvedHint")}
              />
            )}
            {resolvesTicket(action, options.statuses) && action.notifyTeam !== true && actions.some((a) => a.type === "notify") && (
              <p className="mt-1 ml-7 mr-10 text-xs text-muted">{t("emailRules.notifyStillSent")}</p>
            )}
            {/* Ticked, it still cannot tell the team: what is turned off adds up, and the notifications action turns the new ticket notice off */}
            {resolvesTicket(action, options.statuses) && action.notifyTeam === true && actions.some(keepsNewTicketFromTeam) && (
              <p className={AMBER_NOTE}>
                <WarningIcon className="w-3.5 h-3.5 mt-px shrink-0" />
                {t("emailRules.teamSilencedWins")}
              </p>
            )}
            {silencesTeam(action) && actions.some((a) => a.type === "notify") && (
              <p className="mt-1 ml-1 mr-10 text-xs text-muted">{t("emailRules.notifyStillSent")}</p>
            )}
            {leavesUnassigned(action, actions, options.statuses) && (
              <p className={AMBER_NOTE}>
                <WarningIcon className="w-3.5 h-3.5 mt-px shrink-0" />
                {t("emailRules.warnNobodyAssigned")}
              </p>
            )}
            {incomplete && <p id={rowErrorId} className="mt-1 text-xs text-red-600 dark:text-red-400">{t("emailRules.actionMissingValue")}</p>}
          </div>
        );
      })}
      {markEmpty && actions.length === 0 && (
        <p id={errorId} role="alert" className="text-xs text-red-600 dark:text-red-400">{t("emailRules.noActions")}</p>
      )}
      <button
        ref={addButton}
        type="button"
        aria-describedby={markEmpty && actions.length === 0 ? errorId : undefined}
        onClick={() => onChange([...actions, { type: typesFor(actions.length).find((type) => !actions.some((a) => a.type === type)) ?? "set-priority" }])}
        className="text-xs font-body-semibold text-primary hover:underline cursor-pointer"
      >
        + {t("emailRules.addAction")}
      </button>
    </div>
  );
}
