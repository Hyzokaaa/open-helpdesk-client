import { http } from "@modules/app/modules/http/domain/http";

/** The installation's default language; null leaves it to each visitor's browser. */
export async function getSystemLanguage(): Promise<string | null> {
  const res = await http.get<{ defaultLanguage: string | null }>("/admin/language");
  return res.data.defaultLanguage;
}

export async function updateSystemLanguage(defaultLanguage: string | null): Promise<string | null> {
  const res = await http.patch<{ defaultLanguage: string | null }>("/admin/language", { defaultLanguage });
  return res.data.defaultLanguage;
}
