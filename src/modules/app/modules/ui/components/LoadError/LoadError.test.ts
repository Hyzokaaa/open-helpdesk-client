import { beforeAll, describe, expect, it, vi } from "vitest";
import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import LoadError from "./LoadError";

const render = (props: { message: string; onRetry?: () => void }) => renderToStaticMarkup(createElement(LoadError, props));

// Rendered on the server (no DOM in these tests): the reader's language comes from a stored English
beforeAll(() => {
  vi.stubGlobal("window", { localStorage: { getItem: () => "en", setItem: () => {}, removeItem: () => {} } });
});

describe("LoadError", () => {
  it("says what failed as an alert, with a way to try again", () => {
    const html = render({ message: "The reports could not be loaded.", onRetry: () => {} });
    expect(html).toContain('role="alert"');
    expect(html).toContain("The reports could not be loaded.");
    expect(html).toMatch(/<button[^>]*>.*Try again.*<\/button>/);
  });

  it("offers no retry when there is nothing to try again", () => {
    const html = render({ message: "Nope" });
    expect(html).toContain("Nope");
    expect(html).not.toContain("<button");
  });
});
