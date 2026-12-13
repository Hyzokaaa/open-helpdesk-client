import type { TranslationKey } from "@modules/app/i18n/translations";
import type { ConditionField, ConditionOperator } from "../domain/rule-conditions";
import type { RuleActionType } from "../domain/rule-actions";

const FIELD_KEYS: Record<ConditionField, TranslationKey> = {
  from: "emailRules.fieldFrom",
  subject: "emailRules.fieldSubject",
  to: "emailRules.fieldTo",
};

const OPERATOR_KEYS: Record<ConditionOperator, TranslationKey> = {
  contains: "emailRules.opContains",
  equals: "emailRules.opEquals",
  "starts-with": "emailRules.opStartsWith",
  "ends-with": "emailRules.opEndsWith",
};

const ACTION_KEYS: Record<RuleActionType, TranslationKey> = {
  reject: "emailRules.actionReject",
  "set-department": "emailRules.actionSetDepartment",
  "set-priority": "emailRules.actionSetPriority",
  "set-category": "emailRules.actionSetCategory",
  "add-tags": "emailRules.actionAddTags",
  "assign-to": "emailRules.actionAssignTo",
  "set-organization": "emailRules.actionSetOrganization",
  "set-status": "emailRules.actionSetStatus",
  "set-project": "emailRules.actionSetProject",
  "set-custom-field": "emailRules.actionSetCustomField",
  notify: "emailRules.actionNotify",
  "add-participants": "emailRules.actionAddParticipants",
  "do-not-email": "emailRules.actionDoNotEmail",
  notifications: "emailRules.actionNotifications",
  "add-comment": "emailRules.actionAddComment",
};

export const fieldLabelKey = (field: ConditionField): TranslationKey => FIELD_KEYS[field];
export const operatorLabelKey = (operator: ConditionOperator): TranslationKey => OPERATOR_KEYS[operator];
export const actionLabelKey = (type: RuleActionType): TranslationKey => ACTION_KEYS[type] ?? "emailRules.actionType";
