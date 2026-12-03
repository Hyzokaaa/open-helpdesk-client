import { useState } from "react";
import ConfirmModal from "@modules/app/modules/ui/components/ConfirmModal/ConfirmModal";
import useTranslation from "@modules/app/i18n/useTranslation";
import { customFromInstant, customReadFromProblem, readFromOptions, resumeRequest, type ReadFromOption, type ResumeRequest } from "@modules/workspace/domain/mailbox-read-from";
import type { MailboxDto } from "../../services/mailbox.service";
import MailboxReadFrom from "./MailboxReadFrom";

interface Props {
  mailbox: MailboxDto;
  busy: boolean;
  /** What to send: a new moment to read from, "since it was paused", or nothing to keep the saved one */
  onResume: (request: ResumeRequest) => void;
  onCancel: () => void;
}

/**
 * Resuming a paused mailbox: from when to read. "Since it was paused" comes first only when the mailbox
 * did read before its pause; otherwise the saved moment is kept by default.
 */
export default function MailboxResumeDialog({ mailbox, busy, onResume, onCancel }: Props) {
  const { t } = useTranslation();
  const paused = { pausedAt: mailbox.pausedAt, lastSyncAt: mailbox.lastSyncAt };
  const [option, setOption] = useState<ReadFromOption>(() => readFromOptions("resume", paused)[0]);
  const [custom, setCustom] = useState(() => customFromInstant(mailbox.readFrom));
  const [tried, setTried] = useState(false);
  const problem = option === "custom" ? customReadFromProblem(custom, new Date()) : null;

  const confirm = () => {
    setTried(true);
    if (problem) return;
    onResume(resumeRequest(option, new Date(), { custom }));
  };

  return (
    <ConfirmModal
      title={t("emailAddresses.resume.title").replace("{address}", mailbox.address)}
      message={t("emailAddresses.resume.text")}
      confirmLabel={t("emailAddresses.resume.confirm")}
      busy={busy}
      onConfirm={confirm}
      onCancel={onCancel}
    >
      <div className="mt-4 text-left">
        <MailboxReadFrom
          where="resume"
          option={option}
          onOption={setOption}
          custom={custom}
          onCustom={setCustom}
          problem={tried ? problem : null}
          saved={mailbox.readFrom}
          paused={paused}
        />
      </div>
    </ConfirmModal>
  );
}
