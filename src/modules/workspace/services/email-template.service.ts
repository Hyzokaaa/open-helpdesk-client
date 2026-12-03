import { http } from "@modules/app/modules/http/domain/http";
import type { CustomerNoticeKind } from "@modules/shared/domain/customer-notices";

/** The customer emails a workspace can word: the same kinds a mailbox turns on and off. */
export type EmailTemplateKind = CustomerNoticeKind;

export type EmailTemplateField = "subject" | "headline" | "body" | "before" | "after";

/** One language's texts; null is "not written". */
export type EmailTemplateTexts = Partial<Record<EmailTemplateField, string | null>>;

export interface EmailTemplateListItem {
  kind: EmailTemplateKind;
  fields: EmailTemplateField[];
  /** The languages the workspace wrote it in; empty: the app's text. */
  languages: string[];
  updatedAt: string | null;
  /** Addresses with their own text for it, and in which languages. */
  mailboxes: { mailboxId: string; languages: string[] }[];
}

export interface EmailFooter {
  phone: string | null;
  website: string | null;
  /** The opening hours line, by language. */
  hours: Record<string, string>;
}

export interface EmailTemplatesOverview {
  templates: EmailTemplateListItem[];
  /** The languages a template can be written in. */
  languages: string[];
  /** Which emails each variable can be used in. */
  variables: { name: string; kinds: EmailTemplateKind[] }[];
  limits: Record<EmailTemplateField, number>;
  footer: EmailFooter;
  /** The addresses that use their own texts. */
  mailboxesWithOwnTemplates: string[];
}

export interface EmailTemplateDetail {
  kind: EmailTemplateKind;
  mailboxId: string | null;
  fields: EmailTemplateField[];
  saved: Record<string, EmailTemplateTexts & { updatedAt: string | null; updatedById: string | null }>;
  /** The workspace's own, when this is an address's. */
  workspace: Record<string, EmailTemplateTexts> | null;
  /** The app's text in each language. */
  builtin: Record<string, EmailTemplateTexts>;
}

export type EmailTemplateProblemCode = "unknown-variable" | "unavailable-variable" | "too-long" | "bad-link";

export interface EmailTemplateProblem {
  field: EmailTemplateField;
  code: EmailTemplateProblemCode;
  detail: string;
}

export interface EmailTemplatePreview {
  subject: string;
  html: string;
  problems: EmailTemplateProblem[];
}

const base = (slug: string) => `/workspaces/${slug}/email-templates`;

export async function listEmailTemplates(slug: string): Promise<EmailTemplatesOverview> {
  return (await http.get<EmailTemplatesOverview>(base(slug))).data;
}

export async function getEmailTemplate(slug: string, kind: EmailTemplateKind, mailboxId: string | null): Promise<EmailTemplateDetail> {
  const query = mailboxId ? `?mailboxId=${encodeURIComponent(mailboxId)}` : "";
  return (await http.get<EmailTemplateDetail>(`${base(slug)}/${kind}${query}`)).data;
}

/** Saves every language at once; an emptied language is removed. */
export async function saveEmailTemplate(
  slug: string,
  kind: EmailTemplateKind,
  mailboxId: string | null,
  languages: Record<string, EmailTemplateTexts>,
): Promise<EmailTemplateDetail> {
  return (await http.put<EmailTemplateDetail>(`${base(slug)}/${kind}`, { mailboxId, languages })).data;
}

/** Back to the app's text (or the workspace's, for an address): every language, or the ones given. */
export async function resetEmailTemplate(slug: string, kind: EmailTemplateKind, mailboxId: string | null, languages?: string[]): Promise<EmailTemplateDetail> {
  return (await http.post<EmailTemplateDetail>(`${base(slug)}/${kind}/reset`, { mailboxId, languages })).data;
}

/** The real email with an example ticket, for what is on screen (saved or not). */
export async function previewEmailTemplate(
  slug: string,
  kind: EmailTemplateKind,
  body: { mailboxId: string | null; lang: string; texts: EmailTemplateTexts },
): Promise<EmailTemplatePreview> {
  return (await http.post<EmailTemplatePreview>(`${base(slug)}/${kind}/preview`, body, { headers: { "X-Silent-Errors": "true" } })).data;
}

/** Sends what is on screen to the person asking, and nobody else. */
export async function sendEmailTemplateTest(
  slug: string,
  kind: EmailTemplateKind,
  body: { mailboxId: string | null; lang: string; texts: EmailTemplateTexts },
): Promise<{ sent: boolean; to: string }> {
  return (await http.post<{ sent: boolean; to: string }>(`${base(slug)}/${kind}/test`, body)).data;
}

export async function updateEmailFooter(slug: string, footer: { phone: string | null; website: string | null; hours: Record<string, string | null> }): Promise<EmailFooter> {
  return (await http.put<EmailFooter>(`${base(slug)}/footer`, footer)).data;
}

/** Whether an address uses its own texts; turning it off keeps them, unused. */
export async function setMailboxOwnTemplates(slug: string, mailboxId: string, enabled: boolean): Promise<{ enabled: boolean }> {
  return (await http.put<{ enabled: boolean }>(`${base(slug)}/mailboxes/${mailboxId}`, { enabled })).data;
}
