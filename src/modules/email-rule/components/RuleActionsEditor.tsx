import { useEffect, useId, useRef } from "react";
import clsx from "clsx";
import Select from "@modules/app/modules/ui/components/Select/Select";
import Input from "@modules/app/modules/ui/components/Input/Input";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { CustomFieldDefinition } from "@modules/custom-field/domain/custom-field-types";
import {
  ACTION_TYPES,
  doNotEmailScope,
  ONCE_PER_RULE,
  actionComplete,
  leavesUnassigned,
  listValue,
  notifyItem,
  notifyTargets,
  overwriteWarnings,
  setsSingleValue,
  type OverwriteWarning,
  type DoNotEmailScope,
  type RuleAction,
  type RuleActionType,
  type RuleWithActions,
} from "../domain/rule-actions";
import { RowIconButton, TrashIcon, WarningIcon } from "./RuleIcons";
import { actionLabelKey } from "./rule-labels";

export interface RuleOption {
  id: string;
  name: string;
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
  /** Team members: who a ticket can be assigned to, or who can be told about it. */
  assignees: RuleOption[];
  categories: RuleOption[];
  tags: RuleOption[];
  priorities: RuleOption[];
  /** Only the ones a rule may set: active and not "done". */
  statuses: RuleStatusOption[];
  projects: RuleOption[];
  customFields: RuleFieldOption[];
  /** Everyone in the workspace, team and contacts: who can follow a ticket. */
  people: RuleOption[];
}

interface Props {
  actions: RuleAction[];
  onChange: (actions: RuleAction[]) => void;
  options: RuleActionOptions;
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
  "assign-to": "assignees",
  "set-category": "categories",
  "set-priority": "priorities",
  "set-status": "statuses",
  "set-project": "projects",
};

const DO_NOT_EMAIL_SCOPES: DoNotEmailScope[] = ["ticket", "sender"];

const AMBER_NOTE = "mt-1 ml-1 mr-10 flex items-start gap-1.5 rounded-md bg-amber-50 border border-amber-200 px-2 py-1 text-xs text-amber-800 dark:bg-amber-950/30 dark:border-amber-800 dark:text-amber-300";

/** Same look as the other inputs, for the kinds the shared Input does not offer (number, date). */
const NATIVE_INPUT = "w-full bg-surface rounded-input border-input transition-all duration-200 outline-none shadow-input text-body border-input-effect px-3 py-1 text-sm";

/** The actions of a rule, with a searchable choice for each value and a warning wherever one may overwrite another. */
export default function RuleActionsEditor({ actions, onChange, options, rulesAbove, markIncomplete = false, markEmpty = false }: Props) {
  const { t } = useTranslation();
  const warnings = overwriteWarnings(actions, rulesAbove);
  const errorId = useId();
  const listRef = useRef<HTMLDivElement>(null);
  const addButton = useRef<HTMLButtonElement>(null);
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

  const update = (index: number, patch: Partial<RuleAction>) => onChange(actions.map((a, i) => (i === index ? { ...a, ...patch } : a)));

  const warningText = (w: OverwriteWarning) =>
    w.kind === "earlier-in-rule"
      ? t("emailRules.warnEarlierInRule")
      : t(w.aboveStops ? "emailRules.warnRuleAboveStops" : "emailRules.warnRuleAbove").replace("{rule}", w.ruleName);

  const notFound = (id: string) => t("emailRules.notFound").replace("{value}", id);
  // The selects of a row have no visible label: their names say which action they belong to
  const valueName = (index: number) => t("emailRules.actionValue").replace("{n}", String(index + 1));

  /** The action types this row can take: lists, reject and do-not-email only once per rule. */
  const typesFor = (index: number) => ACTION_TYPES.filter((type) =>
    !ONCE_PER_RULE.includes(type) || !actions.some((a, i) => i !== index && a.type === type));

  const typeLabel = (type: RuleActionType, index: number) => {
    const label = t(actionLabelKey(type));
    // Two custom field actions overwrite each other only on the same field: that one warns below
    const used = setsSingleValue(type) && type !== "set-custom-field" && actions.some((a, i) => i !== index && a.type === type);
    return used ? `${label} · ${t("emailRules.alreadyInRule")}` : label;
  };

  /** Chips for what is chosen, and a searchable choice to add one more. */
  const multiPick = (chosen: string[], list: RuleOption[], onPick: (ids: string[]) => void, actionIndex: number) => {
    const name = (id: string) => list.find((o) => o.id === id)?.name ?? notFound(id);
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

  /** Team members first, then departments: a department tells everyone in it. */
  const notifyOptions: RuleOption[] = [
    ...options.assignees.map((m) => ({ id: notifyItem({ kind: "user", id: m.id }), name: m.name })),
    ...options.departments.map((d) => ({ id: notifyItem({ kind: "department", id: d.id }), name: t("emailRules.notifyDepartment").replace("{name}", d.name) })),
  ];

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
        return <div className="flex-1" />;
      case "do-not-email":
        return (
          <div className="flex-1 min-w-0">
            <Select
              options={DO_NOT_EMAIL_SCOPES}
              label={(scope) => t(scope === "sender" ? "emailRules.scopeSender" : "emailRules.scopeTicket")}
              value={(scope) => scope === doNotEmailScope(action)}
              onChange={(scope) => update(index, { value: scope })}
              ariaLabel={valueName(index)}
              searchable={false}
              size="sm"
            />
          </div>
        );
      case "add-tags":
        return multiPick(listValue(action.value), options.tags, (ids) => update(index, { value: ids.join(",") }), index);
      case "add-participants":
        return multiPick(listValue(action.value), options.people, (ids) => update(index, { value: ids.join(",") }), index);
      case "notify":
        return multiPick(notifyTargets(action.value).map(notifyItem), notifyOptions, (ids) => update(index, { value: ids.join(",") }), index);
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
    if (type === "notify") return t("emailRules.notifyHint");
    if (type === "do-not-email") return t(doNotEmailScope(action) === "sender" ? "emailRules.doNotEmailHint" : "emailRules.doNotEmailTicketHint");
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
                  onChange={(type) => update(index, { type, value: undefined, fieldId: undefined })}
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
