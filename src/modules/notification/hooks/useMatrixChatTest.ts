import { useState } from "react";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import useTranslation from "@modules/app/i18n/useTranslation";
import { TranslationKey } from "@modules/app/i18n/translations";
import { MatrixChatDto, MatrixChatState, testMatrixChat } from "../services/matrix-account.service";

/** The server's reasons a test could not even be tried, by their stable code. */
const ERRORS: Record<string, TranslationKey> = {
  "matrix-not-connected": "matrixAccount.notConnected",
  "matrix-bot-gone": "matrixAccount.botGone",
};

/** The last test of a chat: sent, or the reason it did not go out, already in the user's language. */
type Outcome = { sent: true } | { sent: false; failure: string };

/** The chat's state as the server read it from Matrix; older servers only say whether it is paused. */
export function matrixChatState(chat: MatrixChatDto | null): MatrixChatState | null {
  if (!chat) return null;
  return chat.state ?? (chat.paused ? "left" : null);
}

/**
 * Test notices in the user's personal chats with bots: one at a time, the last result kept per bot.
 * A sent notice is read against the chat's state at render time, because the test may have opened
 * the chat, which then waits for the invitation to be accepted before it rings.
 */
export default function useMatrixChatTest() {
  const { t } = useTranslation();
  const [testing, setTesting] = useState<string | null>(null);
  const [outcomes, setOutcomes] = useState<Record<string, Outcome>>({});

  const send = async (botId: string, onDone?: () => void) => {
    setTesting(botId);
    let outcome: Outcome;
    try {
      const result = await testMatrixChat(botId);
      outcome = result.success ? { sent: true }
        : { sent: false, failure: result.reason === "paused" ? t("matrixAccount.testPaused")
          : result.reason === "bot-gone" ? t("matrixAccount.botGone")
          : t("matrixAccount.testFailed").replace("{error}", result.error ?? "") };
      onDone?.();
    } catch (err) {
      const e = err as HttpResponseError;
      const key = e.status === 429 ? "matrixAccount.tooSoon" : (e.code && ERRORS[e.code]) || "matrixAccount.error";
      outcome = { sent: false, failure: t(key) };
    } finally {
      setTesting(null);
    }
    setOutcomes((prev) => ({ ...prev, [botId]: outcome }));
  };

  /**
   * What to tell about a bot's last test, or null before any. elsewhere: shown away from the user's
   * own Matrix settings, where "Invite me again" is not at hand.
   */
  const message = (botId: string, state: MatrixChatState | null, elsewhere = false): { sent: boolean; text: string } | null => {
    const outcome = outcomes[botId];
    if (!outcome) return null;
    if (!outcome.sent) return { sent: false, text: outcome.failure };
    if (state !== "invited") return { sent: true, text: t("matrixAccount.testSent") };
    return { sent: true, text: t(elsewhere ? "matrixAccount.testSentInvitedElsewhere" : "matrixAccount.testSentInvited") };
  };

  return { testing, send, message };
}
