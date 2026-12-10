import { useState } from "react";
import { Link, useNavigate } from "react-router";
import Card from "@modules/app/modules/ui/components/Card/Card";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Select from "@modules/app/modules/ui/components/Select/Select";
import useTranslation from "@modules/app/i18n/useTranslation";
import { MatrixSetupDto } from "@modules/notification/services/matrix-account.service";
import { MATRIX_SETUP_FROM_ACCOUNT } from "@modules/workspace/domain/matrix-setup-return";

import { workspacePath } from "@modules/workspace/domain/workspace-path";
interface Props {
  setup: MatrixSetupDto;
}

/** Beyond this many workspaces, the picker gets a search box. */
const SEARCH_FROM = 6;

const workspaceMatrixPath = (slug: string) => workspacePath(slug, `settings/matrix?${MATRIX_SETUP_FROM_ACCOUNT}`);

/**
 * Shown to the team when no bot can write to them yet: personal notices on Matrix exist, and this is
 * what is missing. One way to fix it, whatever the number of workspaces: the installation's bot for a
 * system admin, the one workspace they run, a picker among several, or whom to ask.
 */
export default function MatrixSetupCard({ setup }: Props) {
  const { t } = useTranslation();
  const navigate = useNavigate();
  const [picked, setPicked] = useState(setup.workspaces[0]?.slug ?? null);
  const linkClass = "text-sm text-primary hover:underline font-body-semibold";

  const action = setup.installation ? (
    <p className="mt-2">
      <Link to={`/dashboard/admin/settings/matrix?${MATRIX_SETUP_FROM_ACCOUNT}`} className={linkClass}>{t("matrixSetup.connectInstallation")} →</Link>
    </p>
  ) : setup.workspaces.length === 1 ? (
    <p className="mt-2">
      <Link to={workspaceMatrixPath(setup.workspaces[0].slug)} className={linkClass}>
        {t("matrixSetup.connectWorkspace").replace("{workspace}", setup.workspaces[0].name)} →
      </Link>
    </p>
  ) : setup.workspaces.length > 1 ? (
    <div className="mt-3">
      <p className="text-xs font-body-semibold text-heading mb-1.5">{t("matrixSetup.pickWorkspace")}</p>
      <div className="flex flex-wrap items-center gap-2">
        <div className="w-64 max-w-full">
          <Select
            options={setup.workspaces}
            label={(ws) => ws.name}
            value={(ws) => ws.slug === picked}
            onChange={(ws) => setPicked(ws.slug)}
            searchable={setup.workspaces.length > SEARCH_FROM}
          />
        </div>
        <Button size="sm" color="primary" disabled={!picked} onClick={() => picked && navigate(workspaceMatrixPath(picked))}>
          {t("matrixSetup.configure")}
        </Button>
      </div>
    </div>
  ) : (
    <p className="text-sm text-muted mt-2">{t("matrixSetup.askAdmin")}</p>
  );

  return (
    <Card className="p-5">
      <h3 className="text-sm font-body-semibold text-heading mb-3">{t("matrixAccount.title")}</h3>
      <div className="flex gap-3 rounded-lg border border-amber-200 bg-amber-50 p-4 dark:border-amber-800 dark:bg-amber-950/30">
        <span aria-hidden="true" className="w-7 h-7 shrink-0 rounded-md bg-amber-200 text-amber-800 grid place-items-center font-body-bold dark:bg-amber-800 dark:text-amber-100">!</span>
        <div className="min-w-0 flex-1">
          <p className="text-sm font-body-semibold text-heading">{t("matrixSetup.notYet")}</p>
          <p className="text-sm text-body mt-1">{t("matrixSetup.missing")}</p>
          {action}
        </div>
      </div>
    </Card>
  );
}
