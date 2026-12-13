import { useEffect, useState } from "react";
import { toast } from "react-toastify";
import { HttpResponseError } from "@modules/app/modules/http/domain/http";
import Button from "@modules/app/modules/ui/components/Button/Button";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import MatrixBotForm from "@modules/workspace/components/MatrixBotForm";
import MatrixBotCard from "@modules/workspace/components/MatrixBotCard";
import useMatrixSelfTest from "@modules/notification/hooks/useMatrixSelfTest";
import { MatrixBotDto, connectSystemMatrixBot, disconnectSystemMatrixBot, getSystemMatrixBot, resolveSystemMatrixServer } from "@modules/workspace/services/matrix.service";

/** The installation's Matrix bot: the one workspaces without their own write their notices with. */
export default function SystemMatrixSettings() {
  const { t } = useTranslation();
  const [bot, setBot] = useState<MatrixBotDto | null>(null);
  const [loading, setLoading] = useState(true);
  const [editing, setEditing] = useState(false);
  const [confirmDisconnect, setConfirmDisconnect] = useState(false);

  useEffect(() => {
    getSystemMatrixBot().then(setBot).finally(() => setLoading(false));
  }, []);

  const selfTest = useMatrixSelfTest(bot?.userId ?? null);

  if (loading) return null;

  const handleDisconnect = async () => {
    setConfirmDisconnect(false);
    try {
      const { sessionEnded } = await disconnectSystemMatrixBot();
      setBot(null);
      toast.success(t(sessionEnded ? "matrix.disconnected" : "matrix.disconnectedOffline"));
    } catch (err) {
      toast.error((err as HttpResponseError).message);
    }
  };

  return (
    <div data-setting="system-matrix-bot" className="space-y-2">
      <p className="text-xs text-muted mb-5">{t("matrix.installationDescription")}</p>

      <h3 className="text-sm font-body-semibold text-heading">{t("matrix.bot")}</h3>
      <MatrixBotCard
        bot={bot}
        kind={t(bot ? "matrix.usingInstallationBot" : "matrix.noInstallationBotHint")}
        actions={bot && (
          <>
            {selfTest.button}
            <Button size="xs" color="light" onClick={() => setEditing(true)} disabled={editing}>{t("tickets.edit")}</Button>
            <Button size="xs" color="danger" onClick={() => setConfirmDisconnect(true)}>{t("matrix.disconnect")}</Button>
          </>
        )}
      >
        {selfTest.message}
      </MatrixBotCard>

      {/* With no bot the form is open: connecting one is the next step; changing one opens it under the bot */}
      {(!bot || editing) && (
        <MatrixBotForm
          key={bot?.userId ?? "new"}
          connect={connectSystemMatrixBot}
          resolveServer={resolveSystemMatrixServer}
          current={bot && { ...bot, label: t("matrix.installationBot") }}
          onConnected={(connected) => { setBot(connected); setEditing(false); }}
          onCancel={bot ? () => setEditing(false) : undefined}
        />
      )}

      {confirmDisconnect && (
        <ConfirmModal
          title={t("matrix.disconnectTitle")}
          message={t("matrix.disconnectMessage")}
          confirmLabel={t("matrix.disconnect")}
          danger
          onConfirm={handleDisconnect}
          onCancel={() => setConfirmDisconnect(false)}
        />
      )}
    </div>
  );
}
