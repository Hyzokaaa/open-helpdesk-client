import { createContext, useEffect, useRef, useState, ReactNode } from "react";
import { useLocation } from "react-router";
import { getWorkspace } from "../services/workspace.service";
import { getPalette, DEFAULT_PALETTE, PALETTES, PaletteDefinition } from "../domain/palettes";
import { needsDarkText } from "../domain/color-scale";
import useConfig from "@modules/app/hooks/useConfig";
import { AvatarStyleContext } from "@modules/user/context/avatar-style-context";
import { isAvatarStyle, type AvatarStyle } from "@modules/user/domain/avatar-style";
import { TicketOpenModeContext } from "@modules/ticket/context/ticket-open-mode-context";
import { isTicketOpenMode, type TicketOpenMode } from "@modules/ticket/domain/ticket-open-mode";

import useWorkspaceSlug from "@modules/workspace/hooks/useWorkspaceSlug";
interface PaletteContextValue {
  palette: string;
  setPalette: (name: string) => void;
  clearWorkspacePalette: () => void;
}

export const PaletteContext = createContext<PaletteContextValue>({
  palette: DEFAULT_PALETTE,
  setPalette: () => {},
  clearWorkspacePalette: () => {},
});

function applyPalette(def: PaletteDefinition) {
  const root = document.documentElement;
  Object.entries(def.scale).forEach(([shade, color]) => {
    root.style.setProperty(`--color-primary-${shade}`, color);
  });
  root.style.setProperty('--palette-accent-rgb', def.accentRgb);
  const lightPrimary = needsDarkText(def.scale['600']);
  root.style.setProperty('--color-primary-contrast', lightPrimary ? '#1f2937' : '#ffffff');
  root.style.setProperty('--color-primary-badge-bg', lightPrimary ? '#f3f4f6' : def.scale['100']);
  root.style.setProperty('--color-primary-badge-text', lightPrimary ? '#374151' : def.scale['700']);
}

function clearPalette() {
  const root = document.documentElement;
  const defaultDef = PALETTES[DEFAULT_PALETTE];
  Object.keys(defaultDef.scale).forEach((shade) => {
    root.style.removeProperty(`--color-primary-${shade}`);
  });
  root.style.removeProperty('--palette-accent-rgb');
  root.style.removeProperty('--color-primary-contrast');
  root.style.removeProperty('--color-primary-badge-bg');
  root.style.removeProperty('--color-primary-badge-text');
}

export function PaletteProvider({ children }: { children: ReactNode }) {
  const workspaceSlug = useWorkspaceSlug();
  const location = useLocation();
  const { domainWorkspaces } = useConfig();
  const [palette, setPaletteState] = useState<string>(DEFAULT_PALETTE);
  const lastSlugRef = useRef<string | null>(null);
  // Loaded with the palette, from the same request: the open workspace's own avatar style
  const [workspaceAvatarStyle, setWorkspaceAvatarStyle] = useState<AvatarStyle | null>(null);
  // And where its tickets open
  const [workspaceTicketOpenMode, setWorkspaceTicketOpenMode] = useState<TicketOpenMode | null>(null);
  const [ticketOpenModeFor, setTicketOpenModeFor] = useState<string | null>(null);

  const domainPalette = domainWorkspaces?.length === 1 ? domainWorkspaces[0].palette : null;
  const isHome = location.pathname === '/dashboard' || location.pathname === '/dashboard/';

  useEffect(() => {
    if (isHome && !domainWorkspaces) {
      lastSlugRef.current = null;
      setWorkspaceAvatarStyle(null);
      setWorkspaceTicketOpenMode(null);
      clearPalette();
      setPaletteState(DEFAULT_PALETTE);
      return;
    }

    const slug = workspaceSlug ?? lastSlugRef.current ?? domainWorkspaces?.[0]?.slug;

    if (workspaceSlug) {
      lastSlugRef.current = workspaceSlug;
    }

    const showPalette = (name: string) => {
      setPaletteState(name);
      if (name !== DEFAULT_PALETTE) {
        applyPalette(getPalette(name));
      } else {
        clearPalette();
      }
    };

    // Falling back to the custom domain's workspace: the public resolve-domain data already
    // carries its palette, and GET /workspaces/:slug is members-only (403 for a visitor).
    if (!workspaceSlug && !lastSlugRef.current && domainWorkspaces?.[0]) {
      showPalette(domainWorkspaces[0].palette ?? DEFAULT_PALETTE);
      return;
    }

    if (!slug) {
      if (domainPalette && domainPalette !== DEFAULT_PALETTE) {
        applyPalette(getPalette(domainPalette));
        setPaletteState(domainPalette);
      } else {
        clearPalette();
        setPaletteState(DEFAULT_PALETTE);
      }
      return;
    }

    // Only cosmetic: a 403 or network error must not raise an error toast
    getWorkspace(slug, { silent: true })
      .then((ws) => {
        showPalette(ws.palette ?? DEFAULT_PALETTE);
        setWorkspaceAvatarStyle(isAvatarStyle(ws.avatarStyle) ? ws.avatarStyle : null);
        setWorkspaceTicketOpenMode(isTicketOpenMode(ws.ticketOpenMode) ? ws.ticketOpenMode : null);
        setTicketOpenModeFor(slug);
      })
      // Keep the current palette; tickets open as the installation or the person chose
      .catch(() => { setWorkspaceTicketOpenMode(null); setTicketOpenModeFor(slug); });
  }, [workspaceSlug, isHome]);

  const setPalette = (name: string) => {
    setPaletteState(name);
    const def = getPalette(name);
    if (name !== DEFAULT_PALETTE) {
      applyPalette(def);
    } else {
      clearPalette();
    }
  };

  const clearWorkspacePalette = () => {
    lastSlugRef.current = null;
    setWorkspaceAvatarStyle(null);
    setWorkspaceTicketOpenMode(null);
    clearPalette();
    setPaletteState(DEFAULT_PALETTE);
  };

  return (
    <PaletteContext.Provider value={{ palette, setPalette, clearWorkspacePalette }}>
      <AvatarStyleContext.Provider value={{ workspaceStyle: workspaceAvatarStyle, setWorkspaceStyle: setWorkspaceAvatarStyle }}>
        <TicketOpenModeContext.Provider value={{ workspaceMode: workspaceTicketOpenMode, setWorkspaceMode: setWorkspaceTicketOpenMode, loadedFor: ticketOpenModeFor }}>
          {children}
        </TicketOpenModeContext.Provider>
      </AvatarStyleContext.Provider>
    </PaletteContext.Provider>
  );
}
