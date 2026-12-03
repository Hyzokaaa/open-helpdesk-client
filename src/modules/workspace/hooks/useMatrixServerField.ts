import { useEffect, useRef, useState } from "react";
import useTranslation from "@modules/app/i18n/useTranslation";
import type { TranslationKey } from "@modules/app/i18n/translations";
import { matrixServerName, shouldApplyMatrixServer, type MatrixServerSuggestion } from "../domain/matrix-server-suggestion";

interface Props {
  /** The bot's Matrix ID, whose server name the address follows */
  userId: string;
  /** Asks the backend where that server name leads (workspace or installation endpoint) */
  resolve: (userId: string) => Promise<MatrixServerSuggestion>;
}

/** The note under the field for each source, as a translation key. */
const NOTES: Record<MatrixServerSuggestion["source"], TranslationKey> = {
  "well-known": "matrix.serverWellKnown",
  "server-well-known": "matrix.serverFederationWellKnown",
  "server-name": "matrix.serverAnswers",
  guess: "matrix.serverGuess",
};

/**
 * The server address of the Matrix bot form. It follows the bot's ID, the way Matrix clients find
 * a server: a new server name brings its address, unless the person typed one. The note says
 * where it came from, and warns when it is only a guess.
 */
export default function useMatrixServerField({ userId, resolve }: Props) {
  const { t } = useTranslation();
  const [url, setUrlValue] = useState("");
  const [typed, setTyped] = useState(false);
  const [suggestion, setSuggestion] = useState<MatrixServerSuggestion | null>(null);
  // The server name being looked up, while the lookup runs
  const [searchingServer, setSearchingServer] = useState<string | null>(null);
  const appliedServerName = useRef("");
  // Suggestions arrive later: read what the field holds now, not a stale closure
  const urlRef = useRef(url);
  urlRef.current = url;
  const typedRef = useRef(typed);
  typedRef.current = typed;

  const serverName = matrixServerName(userId);

  useEffect(() => {
    if (!serverName) return;
    let live = true;
    const timer = setTimeout(() => {
      setSearchingServer(serverName);
      resolve(userId.trim())
        .then((found) => { if (live) setSuggestion(found); })
        .catch(() => undefined)
        .finally(() => { if (live) setSearchingServer(null); });
    }, 500);
    return () => { live = false; clearTimeout(timer); setSearchingServer(null); };
  }, [serverName]);

  useEffect(() => {
    if (!suggestion) return;
    if (!shouldApplyMatrixServer({ suggestion, appliedServerName: appliedServerName.current, typed: typedRef.current, current: urlRef.current })) return;
    setUrlValue(suggestion.homeserverUrl);
    appliedServerName.current = suggestion.serverName;
  }, [suggestion]);

  /** Typed by the person: kept from then on; emptied, the suggestions take over again */
  const setUrl = (value: string) => {
    setTyped(value.trim() !== "");
    setUrlValue(value);
  };

  const showsSuggestion = !typed && !!suggestion && url === suggestion.homeserverUrl;
  const note = !showsSuggestion || !suggestion
    ? null
    : {
        text: t(NOTES[suggestion.source])
          .replace("{server}", suggestion.serverName),
        warning: suggestion.source === "guess",
      };

  // Typed by the person: nothing to look up for them
  const searching = searchingServer && !typed ? t("serverLookup.searching").replace("{domain}", searchingServer) : null;

  return { url, setUrl, note, searching };
}
