/** As the server stores it: 1 to 10 letters (A–Z) or digits. */
export const ORGANIZATION_REFERENCE_MAX = 10;

/** Words that say what kind of company it is, not which one, so they give no initial. */
const COMPANY_WORDS = new Set([
  "AND", "OF", "THE", "Y", "DE", "DEL", "LA", "LAS", "EL", "LOS",
  "LTD", "LIMITED", "LLC", "LLP", "INC", "CORP", "CO", "PLC", "GMBH", "AG", "SA", "SL", "SRL", "SAS", "BV",
]);

/** What the reference field keeps of what is typed: letters and digits, upper case, at most 10. */
export function normalizeOrganizationReference(value: string): string {
  return withoutAccents(value).toUpperCase().replace(/[^A-Z0-9]/g, "").slice(0, ORGANIZATION_REFERENCE_MAX);
}

/**
 * The reference suggested for a new organization from its name, until the person types their own:
 * - a first word already written as an acronym (2 or more capitals or digits) is the reference:
 *   "AVM Storage & Shipping Ltd" → "AVM";
 * - otherwise the initials of its words, leaving out "and", "of", "Ltd" and the like:
 *   "Acme Company" → "AC", "Bank of Northern Ireland" → "BNI";
 * - a single word gives its first three letters: "Globex" → "GLO".
 * Accents are dropped (Ñandú → NAN), and anything else that is not a letter or digit.
 */
export function suggestOrganizationReference(name: string): string {
  const words = withoutAccents(name).split(/[^A-Za-z0-9]+/).filter(Boolean);
  if (words.length === 0) return "";

  if (/^[A-Z0-9]{2,}$/.test(words[0]) && /[A-Z]/.test(words[0])) return normalizeOrganizationReference(words[0]);

  const significant = words.filter((w) => !COMPANY_WORDS.has(w.toUpperCase()));
  const chosen = significant.length > 0 ? significant : words;
  if (chosen.length === 1) return normalizeOrganizationReference(chosen[0].slice(0, 3));
  return normalizeOrganizationReference(chosen.map((w) => w[0]).join(""));
}

function withoutAccents(value: string): string {
  return value.normalize("NFD").replace(/[̀-ͯ]/g, "");
}
