import type { SendingProblem } from "./mailbox-sending";
import type { CustomReadFromProblem } from "./mailbox-read-from";
import type { SentFolderProblem } from "./mailbox-sent-copy";

/**
 * The four parts of a mailbox, as steps when adding one and as tabs when editing it: Inbound (the
 * account it reads and which emails become tickets), Outbound (who customers see as the sender and
 * through which server, or nothing at all), Triggers (which events email the customer) and the
 * review of it all. Every part is always there, so the numbering never moves. They can be opened in
 * any order; what is missing is said once the form is submitted, on each part's tab with its count,
 * and the submit goes to the first field to fix. The ids are internal: the names shown never mention
 * a protocol, the line under each step's title does.
 */
export const MAILBOX_STEPS = ["inbound", "outbound", "triggers", "summary"] as const;
export type MailboxStep = (typeof MAILBOX_STEPS)[number];

/** Editing opens on the review, first, with a "Change" link to each part; adding ends on it. */
export const EDIT_TABS = ["summary", "inbound", "outbound", "triggers"] as const satisfies readonly MailboxStep[];

/** The steps whose blocks the summary lists, each with a "Change" link back to it. */
export const SUMMARY_SECTIONS = ["inbound", "outbound", "triggers"] as const satisfies readonly MailboxStep[];
export type SummarySection = (typeof SUMMARY_SECTIONS)[number];

/** The steps shown, in their order: all of them; adding ends on the review, editing starts on it. */
export function visibleSteps(mode: "add" | "edit"): MailboxStep[] {
  return [...(mode === "add" ? MAILBOX_STEPS : EDIT_TABS)];
}

/**
 * Where a summary block's "Change" goes. While nothing is sent the Triggers block only says that no
 * email goes out, and that is turned back on in Outbound, so it leads there.
 */
export function summaryChangeTarget(section: SummarySection, sendsNothing: boolean): SummarySection {
  return section === "triggers" && sendsNothing ? "outbound" : section;
}

/** A step's number among those shown, from 1 ("Step 2 of 4"). */
export function stepNumber(step: MailboxStep, steps: readonly MailboxStep[]): number {
  return steps.indexOf(step) + 1;
}

/** The translation keys of a step: its name, and its one-line explanation (its tooltip and the line under its title). */
export function stepLabelKey(step: MailboxStep): `emailAddresses.steps.${MailboxStep}` {
  return `emailAddresses.steps.${step}`;
}
/** Editing, the review says that nothing changes until saved, instead of until connected. */
export function stepInfoKey(step: MailboxStep, editing = false): `emailAddresses.stepInfo.${MailboxStep}` | "emailAddresses.stepInfo.summaryEdit" {
  return editing && step === "summary" ? "emailAddresses.stepInfo.summaryEdit" : `emailAddresses.stepInfo.${step}`;
}

/** Which steps hold edits not saved yet, for the dot on their tab; the review holds none of its own. */
export function unsavedSteps(dirty: Partial<Record<MailboxStep, boolean>>): Record<MailboxStep, boolean> {
  return { inbound: !!dirty.inbound, outbound: !!dirty.outbound, triggers: !!dirty.triggers, summary: false };
}

/** The fields an error can point at, in the order they appear on their step. */
export type MailboxField =
  | "address" | "imapHost" | "imapPort" | "imapUser" | "imapPass" | "test"
  | "alias" | "readFrom"
  | "smtpHost" | "smtpPort" | "sameAccount" | "smtpUser" | "smtpPass" | "sendTest" | "sentFolder";

export type MailboxFieldError =
  | { step: "inbound"; field: "address"; code: "required" | "invalid" }
  | { step: "inbound"; field: "imapHost" | "imapUser" | "imapPass"; code: "required" }
  | { step: "inbound"; field: "imapPort"; code: "invalid" }
  | { step: "inbound"; field: "test"; code: "notTested" | "failed" }
  | { step: "inbound"; field: "alias"; code: "aliasTyped" | "aliasSaved" | "aliasTaken" }
  | { step: "inbound"; field: "readFrom"; code: CustomReadFromProblem }
  | ({ step: "outbound" } & SendingProblem)
  | { step: "outbound"; field: "sendTest"; code: "notTested" | "failed" }
  | { step: "outbound"; field: "sentFolder"; code: SentFolderProblem };

export interface MailboxFormState {
  address: string;
  addressValid: boolean;
  imapHost: string;
  portValid: boolean;
  imapUser: string;
  /** A password typed, or a saved one that still applies */
  hasPassword: boolean;
  /** Adding needs a passing connection test; an existing mailbox saves without testing again */
  requireTest: boolean;
  testResult: { success: boolean } | null;
  aliasBlocker: "aliasTyped" | "aliasSaved" | "aliasTaken" | null;
  readFromProblem: CustomReadFromProblem | null;
  /** What the outgoing server misses while it is in use (see sendingProblems); none while nothing is sent */
  sendingProblems: SendingProblem[];
  /** Saving needs a passing "Test sending" (see sendTestRequired) */
  requireSendTest?: boolean;
  sendTestResult?: { success: boolean } | null;
  /** The Sent folder chosen for the copies is the one it reads (see sentCopyPlan); missing means none */
  sentFolderProblem?: SentFolderProblem | null;
}

/** Everything that stops the form from being saved, step by step, in the order of the fields. */
export function mailboxFormErrors(s: MailboxFormState): MailboxFieldError[] {
  const errors: MailboxFieldError[] = [];
  if (!s.address.trim()) errors.push({ step: "inbound", field: "address", code: "required" });
  else if (!s.addressValid) errors.push({ step: "inbound", field: "address", code: "invalid" });
  if (!s.imapHost.trim()) errors.push({ step: "inbound", field: "imapHost", code: "required" });
  if (!s.portValid) errors.push({ step: "inbound", field: "imapPort", code: "invalid" });
  if (!s.imapUser.trim()) errors.push({ step: "inbound", field: "imapUser", code: "required" });
  if (!s.hasPassword) errors.push({ step: "inbound", field: "imapPass", code: "required" });
  // Asking for a test only makes sense once there is something to test with
  const complete = errors.length === 0;
  if (s.requireTest && complete && !s.testResult?.success) errors.push({ step: "inbound", field: "test", code: s.testResult ? "failed" : "notTested" });
  if (s.aliasBlocker) errors.push({ step: "inbound", field: "alias", code: s.aliasBlocker });
  if (s.readFromProblem) errors.push({ step: "inbound", field: "readFrom", code: s.readFromProblem });
  for (const p of s.sendingProblems) errors.push({ step: "outbound", ...p });
  // As on Inbound, the test is asked for once there is something to test with
  if (s.requireSendTest && s.sendingProblems.length === 0 && !s.sendTestResult?.success) {
    errors.push({ step: "outbound", field: "sendTest", code: s.sendTestResult ? "failed" : "notTested" });
  }
  if (s.sentFolderProblem) errors.push({ step: "outbound", field: "sentFolder", code: s.sentFolderProblem });
  return errors;
}

/** How many errors each step has, for the red mark on its tab. */
export function errorCountByStep(errors: MailboxFieldError[]): Record<MailboxStep, number> {
  const counts: Record<MailboxStep, number> = { inbound: 0, outbound: 0, triggers: 0, summary: 0 };
  for (const e of errors) counts[e.step]++;
  return counts;
}

/**
 * The error a submit goes to: the first one of the first step that has any, in the form's order
 * (not the tabs', which start on the review when editing).
 */
export function firstError(errors: MailboxFieldError[]): MailboxFieldError | null {
  for (const step of MAILBOX_STEPS) {
    const found = errors.find((e) => e.step === step);
    if (found) return found;
  }
  return null;
}

/** The error of one field, to show next to it. */
export function errorFor(errors: MailboxFieldError[], field: MailboxField): MailboxFieldError | null {
  return errors.find((e) => e.field === field) ?? null;
}

/**
 * The fields inside Inbound's collapsed "Advanced" section (folder, interval, after processing).
 * None of them can be wrong today; one that can is listed here, so a submit opens the section
 * instead of leaving its error out of sight.
 */
export const INBOUND_ADVANCED_FIELDS: readonly MailboxField[] = [];

/**
 * Whether "Advanced" is open: always while one of its fields has an error, else as the admin left
 * it, else by itself when something in it is not the default, so a changed value is never hidden.
 */
export function advancedExpanded(choice: boolean | null, changed: boolean, errors: MailboxFieldError[], fields: readonly MailboxField[] = INBOUND_ADVANCED_FIELDS): boolean {
  if (errors.some((e) => fields.includes(e.field))) return true;
  return choice ?? changed;
}

/** The step shown after this one, for "Continue"; null on the last (the summary, where the form is submitted). */
export function nextStep(step: MailboxStep, steps: readonly MailboxStep[]): MailboxStep | null {
  const i = steps.indexOf(step);
  return i >= 0 && i < steps.length - 1 ? steps[i + 1] : null;
}

/** The translation key of an error's message. */
export function errorMessageKey(e: MailboxFieldError): string {
  if (e.field === "alias") return `mailbox.saveBlocked.${e.code}`;
  return `mailbox.fieldError.${e.field}.${e.code}`;
}
