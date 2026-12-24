import { notifyWorkspaceSuspended, workspaceSlugOfPath } from "@modules/workspace/domain/workspace-suspension";
import axios, { type InternalAxiosRequestConfig } from "axios";
import { createElement } from "react";
import { toast } from "react-toastify";
import { API_URL } from "@modules/app/domain/constants/env";
import { t } from "@modules/app/i18n/translations";
import {
  LOCAL_STORAGE_KEY,
  LocalStorage,
} from "@modules/app/domain/core/local-storage";
import { clearSession, saveSession, type SessionTokens } from "@modules/app/domain/core/session";
import { renewalFailure, type SessionRenewal } from "@modules/app/domain/core/session-renewal";

import { isShortWorkspacePath } from "@modules/workspace/domain/workspace-path";
import { runHttpErrorHandlers } from "./http-error-handlers";
export interface HttpResponseError {
  message: string;
  status: number;
  /** A stable name for the reason, when the server gives one: to show it in the user's language. */
  code?: string;
  /** The reason a guard gives for a refusal (e.g. an extension's access rules), when there is one. */
  errorCode?: string;
  /** What comes with that reason, such as what has to be agreed to before trying again. */
  details?: unknown;
  handled?: boolean;
}

const http = axios.create({
  baseURL: API_URL,
});

let sessionExpired = false;
let renewing: Promise<SessionRenewal> | null = null;

async function refreshSession(): Promise<SessionRenewal> {
  const refreshToken = LocalStorage.get(LOCAL_STORAGE_KEY.REFRESH_TOKEN);
  if (!refreshToken) return "rejected";
  try {
    // Plain axios: a failing refresh must not go through these interceptors again
    const res = await axios.post<SessionTokens>(`${API_URL}/auth/refresh`, { refreshToken });
    saveSession(res.data);
    return "renewed";
  } catch (error) {
    // Refused ends the session; not answered (down, restarting, rate limited) keeps it
    return renewalFailure(axios.isAxiosError(error) ? error.response?.status : undefined);
  }
}

/**
 * Gets a fresh access token after a 401. Requests failing together share one refresh, and if
 * the stored token already differs from the one the request sent, another request or tab
 * renewed it meanwhile and a retry is enough.
 */
function renewAccessToken(config: InternalAxiosRequestConfig): Promise<SessionRenewal> {
  const stored = LocalStorage.get(LOCAL_STORAGE_KEY.ACCESS_TOKEN);
  if (stored && config.headers.get("Authorization") !== `Bearer ${stored}`) return Promise.resolve("renewed");
  return renewal();
}

function renewal(): Promise<SessionRenewal> {
  renewing ??= refreshSession().finally(() => { renewing = null; });
  return renewing;
}

/**
 * Trades the refresh token for a new access token, sharing one request among concurrent
 * callers. For connections outside axios, such as the websocket, when theirs has lapsed.
 */
export async function renewSession(): Promise<boolean> {
  return (await renewal()) === "renewed";
}

/**
 * The session could not be renewed: it expired, was signed out elsewhere or revoked. Drop it
 * and, inside the dashboard, send the user to sign in again, back to where they were. Public
 * pages (portal, login…) just lose the stale tokens and stay put.
 */
function handleExpiredSession(): void {
  if (sessionExpired) return; // several requests fail at once
  sessionExpired = true;
  clearSession();

  const { pathname, search } = window.location;
  // The panel: /dashboard…, and on a workspace's own domain its team pages at the root
  if (!pathname.startsWith("/dashboard") && !isShortWorkspacePath(pathname)) {
    sessionExpired = false;
    return;
  }
  const redirect = encodeURIComponent(pathname + search);
  // A full navigation also resets in-memory state such as the user and the permissions cache
  window.location.assign(`/login?expired=1&redirect=${redirect}`);
}

http.interceptors.request.use(
  (config) => {
    const token = LocalStorage.get(LOCAL_STORAGE_KEY.ACCESS_TOKEN);

    if (token) {
      config.headers.authorization = `Bearer ${token}`;
    }

    config.headers['X-Frontend-URL'] = window.location.origin;

    return config;
  },
  (error) => Promise.reject(error),
);

/**
 * A request made with `responseType: 'blob'` gets its error body as a Blob too; read it back
 * as JSON so the server's message reaches the user like for any other request.
 */
async function readErrorBody(data: unknown): Promise<unknown> {
  if (typeof Blob === "undefined" || !(data instanceof Blob)) return data;
  try {
    return JSON.parse(await data.text());
  } catch {
    return undefined;
  }
}

http.interceptors.response.use(
  (response) => response,
  async (error) => {
    const silent = error.config?.headers?.['X-Silent-Errors'] === 'true';

    if (axios.isAxiosError(error) && error.response) {
      let handled = false;
      error.response.data = await readErrorBody(error.response.data);

      // Only a request that carried a token can mean it expired; /auth/* answers 401 for a
      // wrong password, which must stay on the login form.
      const config = error.config as (InternalAxiosRequestConfig & { _retried?: boolean }) | undefined;
      const sentToken = config?.headers?.has("Authorization") ?? false;
      const isAuthEndpoint = config?.url?.startsWith("/auth/") ?? false;
      if (config && error.response.status === 401 && sentToken && !isAuthEndpoint) {
        const renewed = config._retried ? "rejected" : await renewAccessToken(config);
        if (renewed === "renewed") {
          config._retried = true;
          return http(config); // the request interceptor picks up the new token
        }
        // Only a refused renewal signs the user out; a server that did not answer keeps the session
        if (renewed === "rejected") {
          handleExpiredSession();
          handled = true;
        } else {
          // Told apart from a real 401, so nothing that reads it ends the session
          return Promise.reject({ message: t("network.connectionLost"), status: 0 } as HttpResponseError);
        }
      }

      // The session token carries whether the email is verified: right after verifying it (in
      // another tab or device) it still says no. A renewed session reads it again, so the
      // request is retried once with it before telling the person to verify.
      if (config && error.response.status === 403 && error.response.data?.message === "Email not verified" && !config._retried) {
        config._retried = true;
        if (await renewSession()) return http(config);
      }

      if (!silent && error.response.status === 403) {
        if (error.response.data?.message === "Email not verified") {
          toast.warning(t("verification.banner"), {
            toastId: "email-not-verified",
          });
          handled = true;
        }
      }

      // A suspended workspace: its views show the suspended screen instead of an error each
      if (error.response.status === 423 && error.response.data?.code === "workspace-suspended") {
        const slug = workspaceSlugOfPath(config?.url);
        if (slug) notifyWorkspaceSuspended(slug, typeof error.response.data?.reason === "string" ? error.response.data.reason : null);
        handled = true;
      }

      if (!silent && error.response.status === 503) {
        toast.error(t("network.serviceUnavailable"), {
          toastId: "service-unavailable",
        });
        handled = true;
      }

      // An extension (the cloud) may explain errors of its own; then nobody else needs to
      if (runHttpErrorHandlers({
        status: error.response.status,
        data: error.response.data,
        url: config?.url,
        method: config?.method,
        silent: !!silent,
      })) handled = true;

      const rawMessage = error.response.data?.message;
      const message = Array.isArray(rawMessage)
        ? rawMessage.join(", ")
        : rawMessage || error.response.statusText || "Request error";

      const e: HttpResponseError = {
        message,
        status: error.response.status,
        ...(typeof error.response.data?.code === "string" ? { code: error.response.data.code } : {}),
        ...(typeof error.response.data?.errorCode === "string" ? { errorCode: error.response.data.errorCode } : {}),
        ...(error.response.data?.details !== undefined ? { details: error.response.data.details } : {}),
        handled,
      };
      return Promise.reject(e);
    }

    if (!silent) {
      toast.error(t("network.connectionLost"), {
        toastId: "network-error",
      });
    }

    return Promise.reject({
      message: t("network.connectionLost"),
      status: 0,
    } as HttpResponseError);
  },
);

export { http };
