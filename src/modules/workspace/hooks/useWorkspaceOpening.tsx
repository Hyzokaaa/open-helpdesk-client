import { useCallback, useRef, useState, type ReactNode } from "react";
import useExtensions from "@modules/app/extensions/useExtensions";
import type { WorkspaceOpening } from "@modules/app/extensions/extension-context";
import { asksToConfirm } from "../domain/workspace-opening";

interface Pending {
  opening: WorkspaceOpening;
  asked: unknown;
  busy: boolean;
}

interface Attempt {
  run: (confirmation?: unknown) => Promise<unknown>;
  resolve: (value: unknown) => void;
  reject: (error: unknown) => void;
  running: boolean;
  /** Whatever was pressed: often off while the dialog is open, so the dialog itself cannot give it the focus back. */
  opener: HTMLElement | null;
}

/**
 * Creates or restores a workspace through the extension's dialog, when there is one (without it, straight
 * away). `open` resolves with the result, or null when the person changed their mind, and rejects as `run`
 * does; `run` gets what they agreed to, to send it. When the server asks for something else (an amount
 * that changed), the dialog stays with what it asked for. `dialog` goes anywhere in the page.
 */
export default function useWorkspaceOpening(): {
  open: <T>(opening: WorkspaceOpening, run: (confirmation?: unknown) => Promise<T>) => Promise<T | null>;
  dialog: ReactNode;
} {
  const { WorkspaceOpeningDialog } = useExtensions();
  const [pending, setPending] = useState<Pending | null>(null);
  const attempt = useRef<Attempt | null>(null);

  const open = useCallback(<T,>(opening: WorkspaceOpening, run: (confirmation?: unknown) => Promise<T>): Promise<T | null> => {
    if (!WorkspaceOpeningDialog) return run();
    return new Promise<T | null>((resolve, reject) => {
      attempt.current = { run, resolve: resolve as (value: unknown) => void, reject, running: false, opener: document.activeElement as HTMLElement | null };
      setPending({ opening, asked: null, busy: false });
    });
  }, [WorkspaceOpeningDialog]);

  const finish = () => {
    attempt.current = null;
    setPending(null);
  };

  const confirm = async (confirmation?: unknown) => {
    const current = attempt.current;
    if (!current || current.running) return;
    current.running = true;
    setPending((p) => p && { ...p, busy: true });
    try {
      const result = await current.run(confirmation);
      finish();
      current.resolve(result);
    } catch (error) {
      if (asksToConfirm(error)) {
        current.running = false;
        setPending((p) => p && { ...p, busy: false, asked: (error as { details?: unknown }).details ?? null });
        return;
      }
      finish();
      current.reject(error);
    }
  };

  const cancel = () => {
    const current = attempt.current;
    if (!current || current.running) return;
    finish();
    current.resolve(null);
    // Once the page has turned it back on
    setTimeout(() => { if (current.opener?.isConnected && document.activeElement === document.body) current.opener.focus(); });
  };

  return {
    open,
    dialog: WorkspaceOpeningDialog && pending
      ? <WorkspaceOpeningDialog opening={pending.opening} asked={pending.asked} busy={pending.busy} onConfirm={confirm} onCancel={cancel} />
      : null,
  };
}
