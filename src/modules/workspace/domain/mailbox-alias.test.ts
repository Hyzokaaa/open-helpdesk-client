import { describe, expect, it } from "vitest";
import { translate } from "@modules/app/i18n/translations";
import { aliasOverlaps, aliasSpecificity, isValidAlias, mailboxSpecificity, sameInbox, wholeDomainOf, wildcardTakenBy } from "./mailbox-alias";
import { aliasProblem } from "./email-addresses";

const inbox = { imapHost: "mail.d.com", imapUser: "helpdesk@d.com", imapFolder: "INBOX" };
const helpdesk = { address: "helpdesk@d.com", addressMode: "aliases", acceptedAddresses: ["*@d.com"], ...inbox };

describe("isValidAlias", () => {
  it("takes an exact address or one * before the @ with a real domain", () => {
    for (const ok of ["a@d.com", "helpdesk-*@d.com", "*-noc@d.com", "*@d.com"]) expect(isValidAlias(ok)).toBe(true);
  });
  it("refuses two *, a * in the domain, a lone * or no domain", () => {
    for (const bad of ["a*b*@d.com", "a@*.com", "*", "*@", "helpdesk-*", "a@d"]) expect(isValidAlias(bad)).toBe(false);
  });
  it("says what is wrong, and refuses a wildcard another mailbox on the inbox has", () => {
    expect(aliasProblem("a*b*@d.com", "helpdesk@d.com", [])).toBe("invalid");
    expect(aliasProblem("helpdesk-*@d.com", "helpdesk@d.com", [], () => "other@d.com")).toBe("taken");
    expect(aliasProblem("helpdesk-*@d.com", "helpdesk@d.com", [])).toBeNull();
  });
});

describe("matching", () => {
  it("matches a wildcard on its fixed parts, the * standing for any text, case aside", () => {
    expect(aliasSpecificity("helpdesk-*@d.com", "HELPDESK-mail.x@d.com")).toBe("helpdesk-@d.com".length);
    expect(aliasSpecificity("helpdesk-*@d.com", "helpdesk-@d.com")).not.toBeNull();
    expect(aliasSpecificity("helpdesk-*@d.com", "help@d.com")).toBeNull();
    expect(aliasSpecificity("*@d.com", "a@other.com")).toBeNull();
    expect(aliasSpecificity("a*a@d.com", "a@d.com")).toBeNull();
  });
  it("puts an exact address before any wildcard, and a longer wildcard before a shorter one", () => {
    const exact = aliasSpecificity("abuse@d.com", "abuse@d.com")!;
    const longer = aliasSpecificity("helpdesk-*@d.com", "helpdesk-x@d.com")!;
    const shorter = aliasSpecificity("*@d.com", "helpdesk-x@d.com")!;
    expect(exact).toBeGreaterThan(longer);
    expect(longer).toBeGreaterThan(shorter);
  });
  it("takes the aliases only in aliases mode", () => {
    expect(mailboxSpecificity({ ...helpdesk, addressMode: "address" }, "x@d.com")).toBeNull();
    expect(mailboxSpecificity(helpdesk, "x@d.com")).not.toBeNull();
  });
  it("tells a whole-domain wildcard", () => {
    expect(wholeDomainOf("*@d.com")).toBe("d.com");
    expect(wholeDomainOf("helpdesk-*@d.com")).toBeNull();
  });
});

describe("mailboxes on the same inbox", () => {
  it("compares server and user without case, INBOX in any case, other folders as written", () => {
    expect(sameInbox(inbox, { imapHost: " MAIL.d.com", imapUser: "HELPDESK@d.com", imapFolder: "inbox" })).toBe(true);
    expect(sameInbox(inbox, { ...inbox, imapFolder: "Support" })).toBe(false);
    expect(sameInbox({ ...inbox, imapFolder: "Support" }, { ...inbox, imapFolder: "support" })).toBe(false);
    expect(sameInbox(inbox, { ...inbox, imapUser: "abuse@d.com" })).toBe(false);
  });
  it("says who gets an email both match: exact over wildcard, longer over shorter, a tie to both", () => {
    const abuse = { address: "abuse@d.com", addressMode: "address", acceptedAddresses: [], fromName: "Abuse", ...inbox };
    const noc = { address: "noc@d.com", addressMode: "aliases", acceptedAddresses: ["helpdesk-*@d.com"], ...inbox };
    const tie = { address: "t@d.com", addressMode: "aliases", acceptedAddresses: ["*@d.com"], ...inbox };
    expect(aliasOverlaps(helpdesk, [abuse])).toEqual([{ mailbox: "Abuse", example: "abuse@d.com", winner: "other", reason: "exact" }]);
    expect(aliasOverlaps(helpdesk, [noc])).toContainEqual(expect.objectContaining({ mailbox: "noc@d.com", winner: "other" }));
    expect(aliasOverlaps(noc, [helpdesk])).toContainEqual(expect.objectContaining({ mailbox: "helpdesk@d.com", winner: "this" }));
    expect(aliasOverlaps(abuse, [helpdesk])).toEqual([{ mailbox: "helpdesk@d.com", example: "abuse@d.com", winner: "this", reason: "exact" }]);
    expect(aliasOverlaps(helpdesk, [tie]).some((o) => o.winner === "both")).toBe(true);
  });
  it("says nothing about mailboxes on another inbox, or when no wildcard is involved", () => {
    expect(aliasOverlaps(helpdesk, [{ address: "abuse@d.com", addressMode: "address", acceptedAddresses: [], ...inbox, imapUser: "abuse@d.com" }])).toEqual([]);
    expect(aliasOverlaps({ ...helpdesk, acceptedAddresses: ["x@d.com"] }, [{ address: "abuse@d.com", addressMode: "address", acceptedAddresses: [], ...inbox }])).toEqual([]);
  });
  it("finds the same wildcard on another mailbox of the inbox only", () => {
    expect(wildcardTakenBy("*@D.com", { address: "n@d.com", ...inbox }, [helpdesk])).toBe("helpdesk@d.com");
    expect(wildcardTakenBy("*@d.com", { address: "n@d.com", ...inbox, imapUser: "n@d.com" }, [helpdesk])).toBeNull();
    expect(wildcardTakenBy("x@d.com", { address: "n@d.com", ...inbox }, [helpdesk])).toBeNull();
  });
  it("has every notice in each language", () => {
    for (const key of ["mailbox.aliasOverlap.other.exact", "mailbox.aliasOverlap.other.longer", "mailbox.aliasOverlap.this.exact", "mailbox.aliasOverlap.this.longer", "mailbox.aliasOverlap.both", "mailbox.aliasWholeDomain", "mailbox.aliasHelp", "mailbox.aliasProblem.taken", "mailbox.saveBlocked.aliasTaken"]) {
      expect(translate(key as never, "en")).not.toBe(key);
      expect(translate(key as never, "es")).not.toBe(key);
    }
  });
});
