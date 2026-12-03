import { useEffect, useId, useRef, useState } from "react";
import Button from "@modules/app/modules/ui/components/Button/Button";
import Input from "@modules/app/modules/ui/components/Input/Input";
import FormInput from "@modules/app/modules/ui/components/FormInput/FormInput";
import clsx from "clsx";
import Checkbox from "@modules/app/modules/ui/components/Checkbox/Checkbox";
import useTranslation from "@modules/app/i18n/useTranslation";
import { aliasOverlaps, isValidAlias, isWildcard, wholeDomainOf } from "@modules/workspace/domain/mailbox-alias";
import type { MailboxDto } from "../../services/mailbox.service";
import type { MailboxDraft } from "@modules/workspace/hooks/useMailboxDraft";
import { errorFor, type MailboxFieldError as FieldError } from "@modules/workspace/domain/mailbox-form-steps";
import MailboxFieldError from "./MailboxFieldError";
import MailboxReadFrom from "./MailboxReadFrom";

const ADDRESS_MODES = [
  { value: "address" as const, labelKey: "mailbox.addressModeAddress" as const, descKey: "mailbox.addressModeAddressDesc" as const },
  { value: "aliases" as const, labelKey: "mailbox.addressModeAliases" as const, descKey: "mailbox.addressModeAliasesDesc" as const },
];

interface Props {
  draft: MailboxDraft;
  /** The workspace's other mailboxes: those reading the same inbox share its emails (see aliasOverlaps) */
  otherMailboxes?: MailboxDto[];
  /** What the last submit found wrong here; empty until the form is submitted */
  errors?: FieldError[];
}

/** Inbound's Tickets section: which emails turn into tickets (the address or its aliases), from when, and starting paused. */
export default function MailboxReceiveTickets({ draft, otherMailboxes = [], errors = [] }: Props) {
  const { t } = useTranslation();
  // What this mailbox shares with the others reading the same inbox, and the wildcards that take a whole domain
  const mine = { address: draft.address, addressMode: draft.addressMode, acceptedAddresses: draft.acceptedAddresses, imapHost: draft.imapHost, imapUser: draft.imapUser, imapFolder: draft.imapFolder };
  const overlaps = draft.addressMode === "aliases" ? aliasOverlaps(mine, otherMailboxes) : [];
  const wholeDomains = draft.addressMode === "aliases" ? draft.acceptedAddresses.map((a) => ({ alias: a, domain: wholeDomainOf(a) })).filter((d) => d.domain) : [];
  const aliasHelpId = useId();

  const { pendingAlias: newAlias, setPendingAlias, pendingAliasProblem } = draft;
  // A submit with a typed alias that is not an address says so at the input; saved ones not valid are marked on their chips
  const aliasSubmitError = errorFor(errors, "alias");
  const aliasSubmitErrorId = useId();
  // A half-typed alias is not "invalid" yet: that is said once Add is pressed or the field is left.
  // A repeat or the own address is a whole address already, so it is said at once.
  const [aliasTried, setAliasTried] = useState(false);
  const aliasError = pendingAliasProblem && (aliasTried || pendingAliasProblem !== "invalid" || aliasSubmitError?.code === "aliasTyped") ? pendingAliasProblem : null;
  const aliasErrorId = useId();
  const aliasesRef = useRef<HTMLDivElement>(null);
  const aliasInputRef = useRef<HTMLDivElement>(null);
  // After removing an alias its button is gone: focus the next one, else the previous, else the input
  const focusAfterRemove = useRef<number | null>(null);

  useEffect(() => {
    const index = focusAfterRemove.current;
    if (index === null) return;
    focusAfterRemove.current = null;
    const buttons = aliasesRef.current?.querySelectorAll<HTMLButtonElement>("[data-alias-remove]") ?? [];
    const target = buttons[Math.min(index, buttons.length - 1)];
    (target ?? aliasInputRef.current?.querySelector("input"))?.focus();
  }, [draft.acceptedAddresses]);

  const changeAlias = (value: string) => {
    setPendingAlias(value);
    setAliasTried(false);
  };
  const removeAlias = (alias: string, index: number) => {
    focusAfterRemove.current = index;
    draft.setAcceptedAddresses(draft.acceptedAddresses.filter((a) => a !== alias));
  };


  const addAlias = () => {
    const alias = newAlias.trim().toLowerCase();
    setAliasTried(true);
    if (!alias || pendingAliasProblem) return;
    draft.setAcceptedAddresses([...draft.acceptedAddresses, alias]);
    setPendingAlias("");
    setAliasTried(false);
  };

  return (
    <div>
      {draft.mailbox?.catchAllRemoved && (
        <p role="note" className="mb-3 rounded-lg border border-amber-300 dark:border-amber-800 bg-amber-50 dark:bg-amber-950/40 px-3 py-2 text-xs text-amber-800 dark:text-amber-300">
          {t("emailAddresses.catchAllRemoved")}
        </p>
      )}
      {/* Two choices, both in sight: cards to pick from, as the ways of sending on Outbound */}
      <fieldset className="mb-4">
        <legend className="text-xs font-body-semibold text-heading mb-1.5">{t("emailAddresses.ticketsSection")}</legend>
        <div className="space-y-2">
          {ADDRESS_MODES.map((mode) => (
            <label
              key={mode.value}
              className={clsx(
                "flex items-start gap-2.5 rounded-lg border px-3 py-2.5 cursor-pointer transition-colors hover:bg-surface-hover",
                draft.addressMode === mode.value ? "border-primary bg-primary/5" : "border-border-card",
              )}
            >
              <input
                type="radio"
                name={`address-mode-${draft.mailbox?.id ?? "new"}`}
                className="mt-1 accent-primary"
                checked={draft.addressMode === mode.value}
                onChange={() => draft.setAddressMode(mode.value)}
              />
              <span className="min-w-0">
                <span className="block text-sm text-body font-body-medium">{t(mode.labelKey)}</span>
                <span className="block text-xs text-muted mt-0.5">{t(mode.descKey)}</span>
              </span>
            </label>
          ))}
        </div>
      </fieldset>

      {draft.addressMode === "aliases" && (
        <div className="mb-4" data-mailbox-field="alias">
          <div ref={aliasesRef} className="flex flex-wrap gap-1.5 mb-2">
            <span className="inline-flex items-center gap-1 px-2.5 py-1 rounded-full bg-primary/10 border border-primary/20 text-xs text-primary">
              {draft.address || t("emailAddresses.thisAddress")}
            </span>
            {draft.acceptedAddresses.map((alias, index) => {
              // Saved before addresses were checked: marked in words too, as the server refuses to save it
              const invalid = !isValidAlias(alias);
              const wildcard = !invalid && isWildcard(alias);
              return (
                <span key={alias} className={`inline-flex items-center gap-1 pl-2.5 pr-1 py-0.5 rounded-full border text-xs ${invalid ? "border-red-400 bg-red-50 dark:bg-red-950/40 text-red-700 dark:text-red-300" : "bg-surface-hover border-border-card text-body"}`}>
                  {alias}
                  {invalid && <span className="font-body-semibold">· {t("mailbox.aliasNotValid")}</span>}
                  {wildcard && <span className="text-muted">· {t("mailbox.aliasWildcard")}</span>}
                  <button
                    type="button"
                    data-alias-remove
                    aria-label={t("mailbox.removeAlias").replace("{address}", alias)}
                    className="inline-flex items-center justify-center min-w-6 min-h-6 rounded-full text-muted hover:text-red-500 hover:bg-surface-active cursor-pointer"
                    onClick={() => removeAlias(alias, index)}
                  >
                    <span aria-hidden="true">&times;</span>
                  </button>
                </span>
              );
            })}
          </div>
          <FormInput label={t("mailbox.aliasInput")} className="!mb-0">
            <div className="flex gap-2">
              <div
                ref={aliasInputRef}
                data-mailbox-focus
                className="flex-1"
                onKeyDown={(e) => { if (e.key === "Enter") { e.preventDefault(); addAlias(); } }}
                onBlur={() => { if (newAlias.trim()) setAliasTried(true); }}
              >
                <Input placeholder="alias@example.com" value={newAlias} onChange={changeAlias} invalid={!!aliasError} describedBy={aliasError ? `${aliasErrorId} ${aliasHelpId}` : aliasHelpId} />
              </div>
              <Button size="xs" type="button" color="light" onClick={addAlias}>{t("mailbox.addAddress")}</Button>
            </div>
            {aliasError && <p id={aliasErrorId} role="alert" className="text-xs text-red-600 dark:text-red-400 mt-1">{t(`mailbox.aliasProblem.${aliasError}`)}</p>}
            {/* Always there: the wildcard is the part people ask about, and so is the server side of it */}
            <p id={aliasHelpId} className="text-xs text-muted mt-1">{t("mailbox.aliasHelp")}</p>
            {!aliasError && aliasSubmitError?.code === "aliasSaved" && <MailboxFieldError id={aliasSubmitErrorId} error={aliasSubmitError} />}
            {!aliasError && newAlias.trim() && <p className="text-xs text-muted mt-1">{t("mailbox.aliasPendingSaved")}</p>}
          </FormInput>
          {/* Never blocking: what these aliases take, and who gets an email two mailboxes on this inbox match */}
          {(wholeDomains.length > 0 || overlaps.length > 0) && (
            <ul aria-live="polite" className="mt-2 space-y-1 text-xs text-amber-800 dark:text-amber-300">
              {wholeDomains.map((d) => (
                <li key={d.alias}>{t("mailbox.aliasWholeDomain").replace("{alias}", d.alias).replace("{domain}", d.domain!)}</li>
              ))}
              {overlaps.map((o) => (
                <li key={`${o.mailbox}-${o.winner}`}>
                  {t((o.winner === "both" ? "mailbox.aliasOverlap.both" : `mailbox.aliasOverlap.${o.winner}.${o.reason}`) as any).replace("{address}", o.example).replace("{mailbox}", o.mailbox)}
                </li>
              ))}
            </ul>
          )}
        </div>
      )}

      <MailboxReadFrom
        where={draft.isEdit ? "edit" : "add"}
        option={draft.readFrom}
        onOption={draft.setReadFrom}
        custom={draft.readFromCustom}
        onCustom={draft.setReadFromCustom}
        problem={errorFor(errors, "readFrom") ? draft.readFromProblem : null}
        saved={draft.mailbox?.readFrom}
      />

      {/* Only when adding: an existing mailbox is paused and resumed from its card */}
      {!draft.isEdit && (
        <Checkbox
          checked={draft.startPaused}
          onChange={draft.setStartPaused}
          label={t("emailAddresses.startPaused")}
          hint={t("emailAddresses.startPausedHint")}
          className="mt-2"
        />
      )}
    </div>
  );
}
