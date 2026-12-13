import { ReactNode, useEffect, useState } from "react";
import { Link } from "react-router";
import Button from "@modules/app/modules/ui/components/Button/Button";
import useTranslation from "@modules/app/i18n/useTranslation";
import { MY_MATRIX_PATH } from "@modules/workspace/domain/matrix-setup-return";
import MatrixTestMessage from "../components/MatrixTestMessage";
import { MyMatrixDto, getMyMatrix } from "../services/matrix-account.service";
import useMatrixChatTest, { matrixChatState } from "./useMatrixChatTest";

/**
 * "Send me a test" for a bot shown in Matrix settings: the bot writes a test notice in the admin's own
 * chat with it, as real notices go. Without a verified Matrix account it points to where to connect one;
 * when the bot does not write to them (not on that workspace's team) there is nothing to offer.
 * Gives the button for the bot's actions and the result to show under it.
 */
export default function useMatrixSelfTest(botUserId: string | null): { button: ReactNode; message: ReactNode } {
  const { t } = useTranslation();
  const chatTest = useMatrixChatTest();
  const [mine, setMine] = useState<MyMatrixDto | null>(null);

  const load = () => getMyMatrix().then(setMine).catch(() => setMine(null));
  useEffect(() => {
    if (botUserId) void load();
  }, [botUserId]);

  const chat = (botUserId && mine?.chats.find((c) => c.botUserId === botUserId)) || null;
  if (!chat) return { button: null, message: null };

  if (mine?.identity?.status !== "verified") {
    return {
      button: null,
      message: (
        <p className="text-exs text-muted mt-1">
          {t("matrix.selfTestNoAccount")}{" "}
          <Link to={MY_MATRIX_PATH} className="text-primary hover:underline">{t("matrix.selfTestConnect")}</Link>
        </p>
      ),
    };
  }

  return {
    button: (
      <Button
        size="xs"
        color="light"
        loading={chatTest.testing === chat.botId}
        ariaLabel={t("matrix.selfTestLabel").replace("{bot}", chat.botUserId)}
        onClick={() => void chatTest.send(chat.botId, load)}
      >
        {t("matrix.selfTest")}
      </Button>
    ),
    message: <MatrixTestMessage message={chatTest.message(chat.botId, matrixChatState(chat), true)} />,
  };
}
