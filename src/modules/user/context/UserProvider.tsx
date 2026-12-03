import { useEffect, useState } from "react";
import { profileErrorEndsSession, reconnectDelay } from "@modules/app/domain/core/session-renewal";
import type { HttpResponseError } from "@modules/app/modules/http/domain/http";
import { t } from "@modules/app/i18n/translations";
import Spinner from "@modules/app/modules/ui/components/Spinner/Spinner";
import { UserContext } from "./user-context";
import { AuthUser } from "../domain/auth-user";
import {
  LOCAL_STORAGE_KEY,
  LocalStorage,
} from "@modules/app/domain/core/local-storage";
import { clearSession } from "@modules/app/domain/core/session";
import { getProfile } from "../services/auth.service";
import useTheme from "@modules/app/hooks/useTheme";
import { Theme } from "@modules/app/context/theme-context";

export function UserProvider({ children }: { children: React.ReactNode }) {
  const [loading, setLoading] = useState(true);
  const [user, setUser] = useState<AuthUser | null>(null);
  /** The server did not answer while the session is still good: it is tried again until it does. */
  const [reconnecting, setReconnecting] = useState(false);
  const { setTheme } = useTheme();

  useEffect(() => {
    if (!LocalStorage.get(LOCAL_STORAGE_KEY.ACCESS_TOKEN)) {
      setLoading(false);
      return;
    }
    let cancelled = false;
    let timer: ReturnType<typeof setTimeout> | undefined;

    const load = (attempt: number) => {
      getProfile()
        .then((profile) => {
          if (cancelled) return;
          setReconnecting(false);
          setUser(profile);
          LocalStorage.set(LOCAL_STORAGE_KEY.LANGUAGE, profile.language);
          if (profile.theme === "light" || profile.theme === "light-border" || profile.theme === "dark" || profile.theme === "dark-deep") {
            setTheme(profile.theme as Theme);
          }
          setLoading(false);
        })
        .catch((error: Partial<HttpResponseError>) => {
          if (cancelled) return;
          // A server restarting or out of reach (an update behind a proxy) is not a reason to sign
          // the user out: the session is kept and the profile asked for again until it answers
          if (!profileErrorEndsSession(error?.status)) {
            setReconnecting(true);
            timer = setTimeout(() => load(attempt + 1), reconnectDelay(attempt));
            return;
          }
          clearSession();
          setUser(null);
          setReconnecting(false);
          setLoading(false);
        });
    };
    load(0);
    return () => {
      cancelled = true;
      if (timer) clearTimeout(timer);
    };
  }, []);

  return (
    <UserContext.Provider value={{ user, loading, setUser }}>
      {reconnecting ? (
        <div role="status" aria-live="polite" className="min-h-screen flex flex-col items-center justify-center gap-3 bg-page px-4 text-center">
          <Spinner />
          <p className="text-sm text-body">{t("network.reconnecting")}</p>
        </div>
      ) : (
        children
      )}
    </UserContext.Provider>
  );
}
