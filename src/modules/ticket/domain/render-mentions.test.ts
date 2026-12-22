import { describe, it, expect } from "vitest";
import { escapeHtml, renderMentions, MENTION_CLASS, mentionPath } from "./render-mentions";

const members = [
  { userId: "u1", firstName: "Ana", lastName: "García" },
  { userId: "u2", firstName: "<img src=x onerror=alert(1)>", lastName: "\"Evil\" O'Neil" },
];

describe("renderMentions", () => {
  it("renders a normal mention as the highlighted span with the member's current name", () => {
    expect(renderMentions("Hi @[Old Name](u1), welcome", members)).toBe(
      `Hi <span class="${MENTION_CLASS}">@Ana García</span>, welcome`,
    );
  });

  it("falls back to the stored name when the member is no longer in the workspace", () => {
    expect(renderMentions("@[Gone User](u9)", members)).toBe(
      `<span class="${MENTION_CLASS}">@Gone User</span>`,
    );
  });

  it("escapes markup in a member's name instead of emitting it as HTML", () => {
    const html = renderMentions("@[x](u2)", members);
    expect(html).not.toMatch(/<img/i);
    expect(html).toBe(
      `<span class="${MENTION_CLASS}">@&lt;img src=x onerror=alert(1)&gt; &quot;Evil&quot; O&#x27;Neil</span>`,
    );
  });

  it("escapes markup in a stored name used as fallback", () => {
    expect(renderMentions("@[<b>bold</b>](u9)", members)).toBe(
      `<span class="${MENTION_CLASS}">@&lt;b&gt;bold&lt;/b&gt;</span>`,
    );
  });

  it("leaves content without mentions untouched", () => {
    const content = "<p>Plain <strong>comment</strong> with an email a@b.c</p>";
    expect(renderMentions(content, members)).toBe(content);
  });

  it("replaces every mention in the content", () => {
    const html = renderMentions("@[a](u1) and @[b](u9)", members);
    expect(html.match(/<span/g)).toHaveLength(2);
  });
});

describe("escapeHtml", () => {
  it("escapes the five HTML-significant characters", () => {
    expect(escapeHtml(`&<>"'`)).toBe("&amp;&lt;&gt;&quot;&#x27;");
  });
});

describe("mentionPath", () => {
  it("leads to the person or the teams page, and nowhere for an id that is not one", () => {
    const path = mentionPath("acme", { people: true, teams: true });
    expect(path("01MA2NTBH8VZ94SME8BBKQ2ES5")).toContain("/members/01MA2NTBH8VZ94SME8BBKQ2ES5");
    expect(path("team:l1")).toMatch(/\/teams\/l1$/);
    expect(path("team:../x")).toBeNull();
    expect(path("../settings")).toBeNull();
  });

  it("leads nowhere whoever may not open the page: the mention stays text", () => {
    const agent = mentionPath("acme", { people: false, teams: true });
    expect(agent("01MA2NTBH8VZ94SME8BBKQ2ES5")).toBeNull();
    expect(agent("team:l1")).toMatch(/\/teams\/l1$/);
    expect(mentionPath("acme", { people: true, teams: false })("team:l1")).toBeNull();
  });
});

describe("names with characters escaped in the stored HTML", () => {
  it("shows them once escaped, as the reader typed them", () => {
    expect(renderMentions("<p>@[Sales &amp; Marketing](team:t1) @[Adm O&#x27;Brien &amp; Co](gone) @[Night &lt;b&gt;x&lt;/b&gt; &quot;q&quot;](team:t2)</p>", members)).toBe(
      `<p><span class="${MENTION_CLASS}">@Sales &amp; Marketing</span> <span class="${MENTION_CLASS}">@Adm O&#x27;Brien &amp; Co</span> <span class="${MENTION_CLASS}">@Night &lt;b&gt;x&lt;/b&gt; &quot;q&quot;</span></p>`,
    );
  });
});
