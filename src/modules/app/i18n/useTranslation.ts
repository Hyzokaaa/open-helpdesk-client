import { useCallback, useEffect, useState } from "react";
import useUser from "@modules/user/hooks/useUser";
import translations, { TranslationKey, browserLanguage, translate } from "./translations";

export default function useTranslation() {
  const { user } = useUser();
  const [localLang, setLocalLang] = useState(browserLanguage);

  useEffect(() => {
    const handler = () => setLocalLang(browserLanguage());
    window.addEventListener("languagechange", handler);
    return () => window.removeEventListener("languagechange", handler);
  }, []);

  const lang = user?.language || localLang;

  const t = useCallback(
    (key: TranslationKey): string => translate(key, lang),
    [lang],
  );

  const tEnum = useCallback(
    (prefix: string, value: string): string => {
      const key = `enum.${prefix}.${value}` as TranslationKey;
      return translations[key] ? translate(key, lang) : value;
    },
    [lang],
  );

  return { t, tEnum, lang };
}
