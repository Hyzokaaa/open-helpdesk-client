import { useEffect, useRef, useState } from "react";
import useMailServerField from "@modules/shared/hooks/useMailServerField";
import { savedPasswordApplies } from "@modules/workspace/domain/saved-password";
import { isValidPort, changeSmtpHost, completeOwnOutbound, initialSendingForm, normalizeMuted, outboundPlan, rememberedList, sendingBlocker, sendingFormChanged, sendingProblems, sendTestRequired, sendsAsOtherAddress, switchSending, type SendingForm } from "@modules/workspace/domain/mailbox-sending";
import type { ConnectionTestOutcome } from "@modules/workspace/components/ConnectionTestResult";
import { isValidEmail } from "@modules/shared/domain/is-valid-email";
import { isValidAlias, wildcardTakenBy } from "@modules/workspace/domain/mailbox-alias";
import { DEFAULT_POLL_INTERVAL, aliasProblem, aliasesToSave, pollIntervalToSend, savedPollInterval } from "@modules/workspace/domain/email-addresses";
import { customFromInstant, customReadFromProblem, readFromInstant, type CustomReadFrom, type ReadFromOption } from "@modules/workspace/domain/mailbox-read-from";
import { mailboxFormErrors } from "@modules/workspace/domain/mailbox-form-steps";
import { defaultSaveSentCopy, sentCopyOffered, sentCopyPlan } from "@modules/workspace/domain/mailbox-sent-copy";
import { sameMuted, sendsNothing, type CustomerNoticeKind, type CustomerNoticesMuted } from "@modules/shared/domain/customer-notices";
import { resolveMailServer } from "../services/email-sender.service";
import { MailboxDto, CreateMailboxRequest, UpdateMailboxRequest, testMailboxConnection } from "../services/mailbox.service";

export type AddressMode = "address" | "aliases";

/**
 * Everything the parts of one mailbox hold (Inbound, Outbound, Triggers) while it is edited or
 * added: the IMAP account, which emails become tickets, how it sends and which events email the
 * customer. The sheet and the add flow share it, so the rules for passwords, tests and sending
 * nothing live in one place.
 */
export default function useMailboxDraft(slug: string, mailbox: MailboxDto | null, otherMailboxes: MailboxDto[] = []) {
  const isEdit = !!mailbox;
  const [address, setAddress] = useState(mailbox?.address ?? "");
  // Host and port follow the address's domain unless typed (see useMailServerField)
  const server = useMailServerField({
    address,
    kind: "imap",
    resolve: (domain) => resolveMailServer(slug, domain),
    saved: mailbox ? { address: mailbox.address, host: mailbox.imapHost, port: mailbox.imapPort } : undefined,
  });
  // A new address's user is the address itself until typed: almost every server logs in with it
  const [imapUserTyped, setImapUserTyped] = useState<string | null>(mailbox ? mailbox.imapUser ?? "" : null);
  const imapUser = imapUserTyped ?? address.trim();
  const [imapPass, setImapPass] = useState("");
  const [imapFolder, setImapFolder] = useState(mailbox?.imapFolder ?? "INBOX");
  const [encryption, setEncryption] = useState(mailbox?.encryption ?? "tls");
  const [pollInterval, setPollInterval] = useState(savedPollInterval(mailbox?.pollInterval));
  // Catch-all is gone: anything but aliases is "only this address" (as the backend migrated it)
  const [addressMode, setAddressMode] = useState<AddressMode>(mailbox?.addressMode === "aliases" ? "aliases" : "address");
  const [acceptedAddresses, setAcceptedAddresses] = useState<string[]>(mailbox?.acceptedAddresses ?? []);
  // The alias typed but not added yet: kept here so saving can take it instead of losing it
  const [pendingAlias, setPendingAlias] = useState("");
  // Which emails the customers of its new tickets receive; an older server says nothing: all of them.
  // Sending nothing is always "all" here (see normalizeMuted), so the switch and the triggers read one value
  const savedMuted: CustomerNoticesMuted = normalizeMuted(mailbox?.customerNotices?.muted ?? []);
  const [customerMuted, setCustomerMutedState] = useState<CustomerNoticesMuted>(savedMuted);
  // The list Outbound's switch brings back when turned on again: the last one chosen in this session
  const lastList = useRef<CustomerNoticeKind[]>(rememberedList([], savedMuted));
  const setCustomerMuted = (muted: CustomerNoticesMuted) => {
    const next = normalizeMuted(muted);
    lastList.current = rememberedList(lastList.current, next);
    setCustomerMutedState(next);
  };
  const setSendsToCustomers = (on: boolean) => setCustomerMuted(switchSending(on, lastList.current));
  // A new mailbox reads from now on; an existing one keeps its moment until another is chosen
  const [readFrom, setReadFrom] = useState<ReadFromOption>(isEdit ? "keep" : "now");
  const [readFromCustom, setReadFromCustom] = useState<CustomReadFrom>(() => customFromInstant(mailbox?.readFrom));
  const [startPaused, setStartPaused] = useState(false);
  const [postProcessAction, setPostProcessAction] = useState(mailbox?.postProcessAction ?? "none");
  const [postProcessFolder, setPostProcessFolder] = useState(mailbox?.postProcessFolder ?? "Open Helpdesk/Processed");

  const [testing, setTesting] = useState(false);
  const [testResult, setTestResult] = useState<ConnectionTestOutcome | null>(null);
  const [folders, setFolders] = useState<string[]>([]);
  // The folder the last test found marked as Sent, for "Detect automatically (Sent)"
  const [detectedSentFolder, setDetectedSentFolder] = useState<string | null>(null);

  // A copy of what it sends, in its Sent folder. A new mailbox follows defaultSaveSentCopy until the box is touched;
  // an existing one shows what it saved. The folder is null while it is detected automatically
  const [saveSentCopyTyped, setSaveSentCopy] = useState<boolean | null>(mailbox ? mailbox.saveSentCopy ?? false : null);
  const [sentFolder, setSentFolder] = useState<string | null>(mailbox?.sentFolder ?? null);

  // How it replies. The outgoing server follows the incoming one until someone types another
  const [initialSending] = useState(() => initialSendingForm(mailbox, { host: mailbox?.imapHost ?? "", user: mailbox?.imapUser ?? "" }));
  const [sendingFields, setSendingFields] = useState(initialSending);
  const [smtpHostFollows, setSmtpHostFollows] = useState(!mailbox?.smtpHost);
  // Set when changing the outgoing server unticked "same account": the form says why
  const [sameAccountDropped, setSameAccountDropped] = useState(false);
  const imapHost = server.host;
  const sending: SendingForm = {
    ...sendingFields,
    smtpHost: smtpHostFollows ? imapHost.trim() : sendingFields.smtpHost,
    imapHost: imapHost.trim(),
    imapUser: imapUser.trim(),
  };
  const changeSending = (changes: Partial<SendingForm>) => {
    if (changes.smtpHost !== undefined) {
      const moved = changeSmtpHost(sending, changes.smtpHost);
      setSmtpHostFollows(false);
      setSameAccountDropped(moved.dropped);
      setSendingFields((prev) => ({ ...prev, ...changes, sameAccount: moved.form.sameAccount }));
      return;
    }
    if (changes.sameAccount !== undefined) setSameAccountDropped(false);
    setSendingFields((prev) => ({ ...prev, ...changes }));
  };

  // The last "Test sending": it unlocks saving only for the details it was run with (see sendTestRequired)
  const [sendTestResult, setSendTestResult] = useState<ConnectionTestOutcome | null>(null);
  useEffect(() => {
    setSendTestResult(null);
  }, [sending.sendMode, sending.smtpHost, sending.smtpPort, sending.smtpUser, sending.smtpPass, sending.sameAccount, sending.smtpEncryption, sending.imapHost, sending.imapUser, imapPass]);

  const portValid = isValidPort(server.port);
  const addressValid = isValidEmail(address);
  // A wildcard another mailbox reading this same inbox already has is refused: no one could say which one gets the email
  const inbox = { address, imapHost: server.host, imapUser: imapUserTyped ?? address.trim(), imapFolder };
  const takenBy = (alias: string) => wildcardTakenBy(alias, inbox, otherMailboxes);
  const pendingAliasProblem = aliasProblem(pendingAlias, address, acceptedAddresses, takenBy);
  // Saved before addresses were checked: the server now refuses them, so the admin has to remove them
  const invalidAliases = acceptedAddresses.filter((a) => !isValidAlias(a));
  /** What stops the aliases from being saved: a typed alias that is not an address, or a saved one that is not. */
  const aliasBlocker: "aliasTyped" | "aliasSaved" | "aliasTaken" | null = addressMode !== "aliases"
    ? null
    : pendingAliasProblem === "invalid" ? "aliasTyped"
    : invalidAliases.length > 0 ? "aliasSaved"
    : pendingAliasProblem === "taken" || acceptedAddresses.some((a) => takenBy(a)) ? "aliasTaken" : null;
  // An empty password field means the saved one only while the server and user stay the same,
  // and only when one was saved: otherwise there is nothing to keep
  const keepsSavedPassword = savedPasswordApplies(mailbox && mailbox.hasPassword !== false ? { host: mailbox.imapHost, user: mailbox.imapUser, unreadable: mailbox.passwordUnreadable } : null, { host: imapHost, user: imapUser });
  const canTest = !!(imapHost.trim() && imapUser.trim() && (imapPass.trim() || keepsSavedPassword) && portValid);
  // A result describes the details it was run with: once they change it no longer applies, nor unlocks saving
  useEffect(() => {
    setTestResult(null);
  }, [imapHost, server.port, imapUser, imapPass, encryption]);

  const testConnection = async (failedText: string) => {
    setTesting(true);
    setTestResult(null);
    try {
      const result = await testMailboxConnection(slug, {
        imapHost: imapHost.trim(),
        imapPort: Number(server.port.trim()),
        imapUser: imapUser.trim(),
        imapPass: imapPass || "__keep__",
        encryption,
        ...(mailbox ? { mailboxId: mailbox.id } : {}),
      });
      setTestResult({ success: result.success, error: result.error, errorCode: result.errorCode });
      if (result.success && result.folders.length > 0) {
        setFolders(result.folders);
        if (!result.folders.includes(imapFolder)) setImapFolder(result.folders[0]);
      }
      if (result.success) setDetectedSentFolder(result.sentFolder ?? null);
    } catch (err) {
      // A refused request (validation, permission, plan, server down) says why; that is what to show
      setTestResult({ success: false, error: (err as { message?: string }).message || failedText });
    } finally {
      setTesting(false);
    }
  };

  const receiveFields = {
    address: address.trim(),
    imapHost: imapHost.trim(),
    imapPort: Number(server.port.trim()),
    imapUser: imapUser.trim(),
    encryption,
    imapFolder: imapFolder.trim() || "INBOX",
    pollInterval: pollInterval || DEFAULT_POLL_INTERVAL,
    addressMode,
    // Hidden when only the address is accepted: invalid leftovers there are dropped, as they never matched anything
    acceptedAddresses: addressMode === "aliases" ? aliasesToSave(acceptedAddresses, pendingAlias, address) : acceptedAddresses.filter(isValidAlias),
    customerNotices: { muted: customerMuted },
    postProcessAction,
    postProcessFolder: postProcessAction === "move" ? postProcessFolder.trim() || null : null,
  };

  const readFromProblem = readFrom === "custom" ? customReadFromProblem(readFromCustom, new Date()) : null;
  /** The instant to send, worked out when saving so "Now" is the moment of the save; undefined keeps the saved one. */
  const readFromToSend = () => readFromInstant(readFrom, new Date(), { custom: readFromCustom });
  // What is missing on the outbound connection, said on that step (it blocks only while in use, see outboundPlan)
  const sendingBlocked = sendingBlocker(mailbox, sending);
  /**
   * The mailbox, as chosen now, sends nothing: its outbound connection is unused, so it never blocks
   * and is saved only when complete. What it holds stays here, so turning sending on shows it again.
   */
  const sendsNothingNow = customerMuted === "all";
  const outbound = outboundPlan(mailbox, sending, { unused: sendsNothingNow });
  // A complete connection of its own, saved or typed: said while it is not used
  const outboundComplete = completeOwnOutbound(mailbox, sending);
  // Each missing field of the outgoing server, said all at once; none while nothing is sent (it blocks nothing then)
  const outboundProblems = sendsNothingNow ? [] : sendingProblems(mailbox, sending);
  const requireSendTest = sendTestRequired(initialSending, sending, { adding: !isEdit, unused: sendsNothingNow, imapPassTyped: !!imapPass.trim() });
  // Offered only while it sends as itself; not offered, nothing of it is sent (see sentCopyPlan)
  const sentCopyIsOffered = sentCopyOffered(sending.sendMode, sendsNothingNow, sendsAsOtherAddress(sending.fromAddress, address));
  const saveSentCopy = saveSentCopyTyped ?? defaultSaveSentCopy(sending.sendMode, sending.smtpHost);
  const sentCopy = sentCopyPlan(mailbox, { saveSentCopy, sentFolder, imapFolder: receiveFields.imapFolder }, { offered: sentCopyIsOffered });
  const customerNoticesChanged = isEdit && !sameMuted(customerMuted, savedMuted);
  // Editing, the outbound connection goes only once someone changed it: what the form only tidies up as it
  // opens (an SMTP user equal to the IMAP one shown as "same account", say) is not a change to save or to mark
  const sendingChanged = sendingFormChanged(initialSending, sending);
  const outboundPatch = isEdit && !sendingChanged ? {} : outbound.patch;
  /** The POST of a new mailbox, its outbound included: it is complete before it reads its first email. */
  const createRequest = (): CreateMailboxRequest => {
    const instant = readFromToSend();
    return { ...receiveFields, imapPass, ...(instant !== undefined && { readFrom: instant }), ...(startPaused && { startPaused: true }), ...outbound.patch, ...sentCopy.patch };
  };
  /**
   * The PATCH of an existing address: its receiving settings, the password only when typed, and the reply fields that changed.
   * `applyToOpenTickets` also gives its open tickets the new customer emails; it only goes with a change of them.
   */
  const updateRequest = (opts: { applyToOpenTickets?: boolean } = {}): UpdateMailboxRequest => {
    const instant = readFromToSend();
    // Customer emails and the poll interval only when changed: an unchanged value is not a change to audit,
    // and an interval saved before the current limits must not block every other edit
    const { customerNotices, pollInterval: interval, ...fields } = receiveFields;
    return {
      ...fields,
      ...pollIntervalToSend(interval, mailbox?.pollInterval),
      ...(customerNoticesChanged && { customerNotices }),
      ...(customerNoticesChanged && opts.applyToOpenTickets && { applyToOpenTickets: true }),
      ...(imapPass.trim() && { imapPass }),
      ...(instant !== undefined && { readFrom: instant }),
      ...outboundPatch,
      ...sentCopy.patch,
    };
  };

  /** Everything that stops saving, by step; shown once the form is submitted. */
  const formErrors = mailboxFormErrors({
    address, addressValid, imapHost, portValid, imapUser,
    hasPassword: !!imapPass.trim() || keepsSavedPassword,
    requireTest: !isEdit,
    testResult,
    aliasBlocker,
    readFromProblem,
    sendingProblems: outboundProblems,
    requireSendTest,
    sendTestResult,
    sentFolderProblem: sentCopy.problem,
  });

  // Editing: which part holds changes not saved yet, for the dot on its tab
  const accountDirty = isEdit && (address !== (mailbox?.address ?? "") || imapHost !== (mailbox?.imapHost ?? "") || server.port !== String(mailbox?.imapPort ?? "993")
    || imapUser !== (mailbox?.imapUser ?? "") || imapPass !== "" || encryption !== (mailbox?.encryption ?? "tls"));
  const ticketsDirty = isEdit && (imapFolder !== (mailbox?.imapFolder ?? "INBOX") || pollInterval !== savedPollInterval(mailbox?.pollInterval)
    || addressMode !== (mailbox?.addressMode === "aliases" ? "aliases" : "address") || readFrom !== "keep"
    || postProcessAction !== (mailbox?.postProcessAction ?? "none") || acceptedAddresses.join(",") !== (mailbox?.acceptedAddresses ?? []).join(",")
    || pendingAlias.trim() !== "");
  const dirtySteps = {
    inbound: accountDirty || ticketsDirty,
    // A change made to the form, and turning sending on or off. In use, any change counts, even one that sends nothing
    // yet (unticking "same account" before typing the account): Save then says what is missing. Unused, only a
    // complete connection is sent, so an incomplete one is not a change
    outbound: isEdit && ((sendingChanged && (!sendsNothingNow || Object.keys(outboundPatch).length > 0)) || Object.keys(sentCopy.patch).length > 0 || sendsNothingNow !== sendsNothing({ muted: savedMuted })),
    triggers: customerNoticesChanged,
  };
  const isDirty = isEdit
    ? dirtySteps.inbound || dirtySteps.outbound || dirtySteps.triggers
    : address.trim() !== "" || imapHost.trim() !== "" || imapPass.trim() !== "";

  return {
    isEdit, mailbox,
    address, setAddress,
    server, imapHost, imapUser, setImapUser: (v: string) => setImapUserTyped(v), imapPass, setImapPass,
    imapFolder, setImapFolder, encryption, setEncryption, pollInterval, setPollInterval,
    addressMode, setAddressMode, acceptedAddresses, setAcceptedAddresses,
    customerMuted, setCustomerMuted, setSendsToCustomers, rememberedMuted: lastList.current, readFrom, setReadFrom, readFromCustom, setReadFromCustom, readFromProblem, startPaused, setStartPaused,
    pendingAlias, setPendingAlias, pendingAliasProblem, invalidAliases, aliasBlocker, addressValid,
    postProcessAction, setPostProcessAction, postProcessFolder, setPostProcessFolder,
    portValid, keepsSavedPassword, canTest, testing, testResult, testConnection, folders,
    sending, changeSending, sameAccountDropped, sendingBlocked, sendingProblemList: sendingProblems(mailbox, sending), sendTestResult, setSendTestResult, requireSendTest,
    sendsNothing: sendsNothingNow, outboundComplete, customerNoticesChanged,
    sentCopyOffered: sentCopyIsOffered, saveSentCopy, setSaveSentCopy: (on: boolean) => setSaveSentCopy(on), sentFolder, setSentFolder, detectedSentFolder,
    createRequest, updateRequest, isDirty, dirtySteps, formErrors,
  };
}

export type MailboxDraft = ReturnType<typeof useMailboxDraft>;
