import { Component, type ReactNode } from "react";
// This boundary wraps the providers, so it cannot use the useTranslation hook;
// the standalone t() reads the stored language from localStorage instead.
import { t } from "@modules/app/i18n/translations";
import { isChunkLoadError, reloadForNewBuild } from "@modules/app/domain/core/stale-build";
import { errorKindOf, errorReport, type ErrorKind } from "@modules/app/domain/core/error-report";
import { APP_VERSION } from "@modules/app/domain/constants/app-version";

interface Props {
  children: ReactNode;
}

interface State {
  error: unknown;
  /** A file of the previous build is missing but the page may not reload again yet */
  reloadRefused: boolean;
  /** When it failed, for the technical details */
  failedAt: Date | null;
  copied: boolean;
}

const ICON: Record<ErrorKind, string> = {
  // A cloud with a slash: no connection
  offline: "M2.25 15a4.5 4.5 0 0 0 4.5 4.5H18a3.75 3.75 0 0 0 1.332-7.257 3 3 0 0 0-3.758-3.848 5.25 5.25 0 0 0-10.233 2.33A4.502 4.502 0 0 0 2.25 15ZM3 3l18 18",
  // Two plugs apart: the server did not answer
  unreachable: "M13.181 8.68a4.503 4.503 0 0 1 1.903 6.405m-9.768-2.782L3.56 14.06a4.5 4.5 0 0 0 6.364 6.365l3.129-3.129m5.614-5.615 1.757-1.757a4.5 4.5 0 0 0-6.364-6.365l-4.5 4.5c-.258.26-.479.541-.661.84m1.903 6.405a4.495 4.495 0 0 1-1.242-.88 4.483 4.483 0 0 1-1.062-1.683m6.587 2.345 5.907 5.907m-5.907-5.907L8.898 8.898M2.991 2.99 8.898 8.9",
  // A warning sign: a fault of the app
  app: "M12 9v3.75m-9.303 3.376c-.866 1.5.217 3.374 1.948 3.374h14.71c1.73 0 2.813-1.874 1.948-3.374L13.949 3.378c-.866-1.5-3.032-1.5-3.898 0L2.697 16.126ZM12 15.75h.007v.008H12v-.008Z",
};

/**
 * The screen when the app fails to show a page: it says in plain words what happened (no
 * connection, the server out of reach, or a fault of the app) and what to do, with the technical
 * details to copy and send to support.
 */
export default class ErrorBoundary extends Component<Props, State> {
  constructor(props: Props) {
    super(props);
    this.state = { error: null, reloadRefused: false, failedAt: null, copied: false };
  }

  static getDerivedStateFromError(error: unknown): Partial<State> {
    return { error, failedAt: new Date() };
  }

  componentDidCatch(error: Error, info: React.ErrorInfo) {
    // A file of the previous build, gone after a deployment: reloading fixes it, no error screen needed
    if (isChunkLoadError(error)) {
      if (reloadForNewBuild()) return;
      this.setState({ reloadRefused: true });
    }
    console.error("ErrorBoundary caught:", error, info.componentStack);
  }

  componentDidUpdate(_: Props, before: State) {
    // Without a connection, the page comes back by itself once it returns
    if (this.state.error && !before.error) window.addEventListener("online", this.handleReload);
  }

  componentWillUnmount() {
    window.removeEventListener("online", this.handleReload);
  }

  handleReload = () => {
    window.location.reload();
  };

  handleHome = () => {
    window.location.assign("/");
  };

  handleCopy = async (report: string) => {
    try {
      await navigator.clipboard.writeText(report);
      this.setState({ copied: true });
      setTimeout(() => this.setState({ copied: false }), 2000);
    } catch {
      // Without clipboard access the text stays there to select by hand
    }
  };

  render() {
    if (!this.state.error) {
      return this.props.children;
    }
    // The page is about to reload into the new build: nothing to show meanwhile
    if (isChunkLoadError(this.state.error) && !this.state.reloadRefused) {
      return null;
    }

    const kind = errorKindOf(this.state.error, navigator.onLine);
    const report = errorReport(this.state.error, {
      href: window.location.href,
      now: this.state.failedAt ?? new Date(),
      version: APP_VERSION,
      userAgent: navigator.userAgent,
    });

    return (
      <div className="min-h-screen flex items-center justify-center bg-page p-6">
        <div role="alert" className="w-full max-w-md bg-surface border border-border-card rounded-xl shadow-sm p-8 text-center">
          <span className="mx-auto mb-4 flex h-12 w-12 items-center justify-center rounded-full bg-surface-active text-primary" aria-hidden="true">
            <svg className="h-6 w-6" fill="none" viewBox="0 0 24 24" strokeWidth={1.5} stroke="currentColor">
              <path strokeLinecap="round" strokeLinejoin="round" d={ICON[kind]} />
            </svg>
          </span>
          <h1 className="text-lg font-body-bold text-heading mb-2">{t(`errorBoundary.${kind}.title`)}</h1>
          <p className="text-sm text-muted mb-6">{t(`errorBoundary.${kind}.message`)}</p>

          <div className="flex flex-wrap justify-center gap-2">
            <button
              type="button"
              onClick={this.handleReload}
              className="px-4 py-2 text-sm font-body-semibold rounded-button bg-primary-600 text-on-primary hover:bg-primary-700 transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
            >
              {t(kind === "app" ? "errorBoundary.reload" : "errorBoundary.retry")}
            </button>
            {kind === "app" && (
              <button
                type="button"
                onClick={this.handleHome}
                className="px-4 py-2 text-sm font-body-semibold rounded-button border border-border-input text-secondary-text hover:bg-surface-hover transition-colors cursor-pointer focus-visible:outline-2 focus-visible:outline-offset-2 focus-visible:outline-primary"
              >
                {t("errorBoundary.home")}
              </button>
            )}
          </div>

          <details className="mt-6 text-left group">
            <summary className="cursor-pointer text-xs font-body-medium text-muted hover:text-heading select-none">
              {t("errorBoundary.details")}
            </summary>
            <div className="mt-2 relative">
              <pre className="text-exs text-secondary-text bg-surface-hover rounded-lg p-3 pr-16 whitespace-pre-wrap break-all font-mono">{report}</pre>
              <button
                type="button"
                onClick={() => this.handleCopy(report)}
                className="absolute top-2 right-2 px-2 py-1 text-exs font-body-semibold rounded-md bg-surface border border-border-input text-secondary-text hover:text-heading cursor-pointer"
              >
                {this.state.copied ? t("errorBoundary.copied") : t("errorBoundary.copy")}
              </button>
            </div>
          </details>
        </div>
      </div>
    );
  }
}
