import { describe, expect, it } from "vitest";
import { normalizeOrganizationReference, suggestOrganizationReference } from "./organization-reference";

describe("suggestOrganizationReference", () => {
  it("takes a first word already written as an acronym", () => {
    expect(suggestOrganizationReference("AVM Storage & Shipping Ltd")).toBe("AVM");
    expect(suggestOrganizationReference("IMSM Ltd")).toBe("IMSM");
    expect(suggestOrganizationReference("3M Company")).toBe("3M");
  });

  it("otherwise takes the initials of the words that name the company", () => {
    expect(suggestOrganizationReference("Acme Company")).toBe("AC");
    expect(suggestOrganizationReference("Bank of Northern Ireland")).toBe("BNI");
    expect(suggestOrganizationReference("Pied Piper Inc.")).toBe("PP");
    expect(suggestOrganizationReference("Distribuciones del Sur SL")).toBe("DS");
  });

  it("takes the first three letters of a single word", () => {
    expect(suggestOrganizationReference("Globex")).toBe("GLO");
    expect(suggestOrganizationReference("Globex Ltd")).toBe("GLO");
    expect(suggestOrganizationReference("Ñandú")).toBe("NAN");
  });

  it("never goes past 10 letters or digits", () => {
    expect(suggestOrganizationReference("A B C D E F G H I J K L")).toBe("ABCDEFGHIJ");
    expect(suggestOrganizationReference("ABCDEFGHIJKLMN Group")).toBe("ABCDEFGHIJ");
  });

  it("suggests nothing for a name without letters or digits", () => {
    expect(suggestOrganizationReference("")).toBe("");
    expect(suggestOrganizationReference(" & - ")).toBe("");
  });
});

describe("normalizeOrganizationReference", () => {
  it("keeps letters and digits in upper case, at most 10", () => {
    expect(normalizeOrganizationReference("avm-1")).toBe("AVM1");
    expect(normalizeOrganizationReference("Ñu 2")).toBe("NU2");
    expect(normalizeOrganizationReference("abcdefghijklm")).toBe("ABCDEFGHIJ");
  });
});
