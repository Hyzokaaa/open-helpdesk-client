import { describe, expect, it } from "vitest";
import { translate, type TranslationKey } from "@modules/app/i18n/translations";
import { mailErrorCause, mailErrorText } from "./mail-error-text";

const en = (k: TranslationKey) => translate(k, "en");
const es = (k: TranslationKey) => translate(k, "es");

describe("mailErrorCause", () => {
  it("reads a server that cannot be reached, with its host and port", () => {
    expect(mailErrorCause("connect ECONNREFUSED 127.0.0.1:1143")).toEqual({ kind: "unreachable", server: "127.0.0.1:1143" });
    expect(mailErrorCause("connect ETIMEDOUT 10.0.0.5:993")).toEqual({ kind: "unreachable", server: "10.0.0.5:993" });
    expect(mailErrorCause("connect EHOSTUNREACH 192.168.1.20:587")).toEqual({ kind: "unreachable", server: "192.168.1.20:587" });
    expect(mailErrorCause("connect ECONNREFUSED ::1:1025")).toEqual({ kind: "unreachable", server: "::1:1025" });
    expect(mailErrorCause("ETIMEDOUT")).toEqual({ kind: "unreachable", server: null });
  });

  it("reads a server name that does not exist", () => {
    expect(mailErrorCause("getaddrinfo ENOTFOUND imap.nowhere.example")).toEqual({ kind: "host-not-found", server: "imap.nowhere.example" });
    expect(mailErrorCause("getaddrinfo EAI_AGAIN smtp.example.com")).toEqual({ kind: "host-not-found", server: "smtp.example.com" });
  });

  it("reads certificate errors", () => {
    expect(mailErrorCause("self-signed certificate")).toEqual({ kind: "certificate", server: null });
    expect(mailErrorCause("unable to verify the first certificate")).toEqual({ kind: "certificate", server: null });
    expect(mailErrorCause("DEPTH_ZERO_SELF_SIGNED_CERT")).toEqual({ kind: "certificate", server: null });
  });

  it("reads a username or password refused, from IMAP and SMTP", () => {
    expect(mailErrorCause("Invalid credentials (Failure)")).toEqual({ kind: "auth", server: null });
    expect(mailErrorCause("[AUTHENTICATIONFAILED] Authentication failed.")).toEqual({ kind: "auth", server: null });
    expect(mailErrorCause("Invalid login: 535 5.7.8 Error: authentication failed")).toEqual({ kind: "auth", server: null });
    expect(mailErrorCause("535 Incorrect authentication data")).toEqual({ kind: "auth", server: null });
  });

  it("knows nothing else, nor an empty error", () => {
    expect(mailErrorCause("No Sent folder found: choose one")).toBeNull();
    expect(mailErrorCause("Mailbox full, 5353 messages")).toBeNull();
    expect(mailErrorCause("")).toBeNull();
    expect(mailErrorCause(null)).toBeNull();
  });
});

describe("mailErrorText", () => {
  it("says it in plain words, the server's text as the detail", () => {
    expect(mailErrorText("connect ECONNREFUSED 127.0.0.1:1143", "imap", en)).toEqual({ text: "Cannot reach the IMAP server (127.0.0.1:1143)", detail: "connect ECONNREFUSED 127.0.0.1:1143" });
    expect(mailErrorText("connect ECONNREFUSED 127.0.0.1:1025", "smtp", en)).toEqual({ text: "Cannot reach the SMTP server (127.0.0.1:1025)", detail: "connect ECONNREFUSED 127.0.0.1:1025" });
    expect(mailErrorText("ETIMEDOUT", "smtp", en)).toEqual({ text: "Cannot reach the SMTP server", detail: "ETIMEDOUT" });
    expect(mailErrorText("getaddrinfo ENOTFOUND imap.nowhere.example", "imap", en)).toEqual({ text: "Server name not found (imap.nowhere.example)", detail: "getaddrinfo ENOTFOUND imap.nowhere.example" });
    expect(mailErrorText("self-signed certificate", "imap", en)).toEqual({ text: "The server's certificate is not valid", detail: "self-signed certificate" });
    expect(mailErrorText("Invalid credentials (Failure)", "imap", en)).toEqual({ text: "The server refused the username or password", detail: "Invalid credentials (Failure)" });
  });

  it("says it in each language", () => {
    expect(mailErrorText("connect ECONNREFUSED 127.0.0.1:1143", "imap", es).text).toBe("No se puede conectar con el servidor IMAP (127.0.0.1:1143)");
    expect(mailErrorText("connect ECONNREFUSED 127.0.0.1:1025", "smtp", es).text).toBe("No se puede conectar con el servidor SMTP (127.0.0.1:1025)");
    expect(mailErrorText("getaddrinfo ENOTFOUND x.example", "smtp", es).text).toBe("No se encuentra el nombre del servidor (x.example)");
    expect(mailErrorText("certificate has expired", "smtp", es).text).toBe("El certificado del servidor no es válido");
    expect(mailErrorText("535 Incorrect authentication data", "smtp", es).text).toBe("El servidor rechazó el usuario o la contraseña");
  });

  it("shows an error it does not know as it came, with no detail", () => {
    expect(mailErrorText("No Sent folder found: choose one", "imap", en)).toEqual({ text: "No Sent folder found: choose one", detail: null });
  });
});
