import { describe, expect, it } from "vitest";
import { htmlToText, isRichText, toEditorHtml } from "./rich-text";

describe("htmlToText", () => {
  it("turns block tags into spaces, removes tags and decodes entities", () => {
    expect(htmlToText("<p>Primera versión</p><p>Tom &amp; Jerry &lt;3&gt; &#39;ok&#39;</p>")).toBe("Primera versión Tom & Jerry <3> 'ok'");
    expect(htmlToText("line<br/>break<ul><li>one</li><li>two</li></ul>")).toBe("line break one two");
  });

  it("keeps mentions as @Name", () => {
    expect(htmlToText("<p>Hola @[Ana Pérez](01HZX5C3V9J8Q2W4E6R8T0Y1U3)</p>")).toBe("Hola @Ana Pérez");
  });
});

describe("isRichText", () => {
  it("tells editor markup from plain text", () => {
    expect(isRichText("<p>Hola</p>")).toBe(true);
    expect(isRichText("Hola equipo,\n\nla impresora")).toBe(false);
    expect(isRichText("Usa a < b y 3 > 2")).toBe(false);
    expect(isRichText(null)).toBe(false);
  });
});

describe("toEditorHtml", () => {
  it("keeps plain text's paragraphs and line breaks, escaped", () => {
    expect(toEditorHtml("Hi Stephen,\n\nIs 3 < 5 & 6 > 2?\r\nThanks,\nLuis")).toBe("<p>Hi Stephen,</p><p>Is 3 &lt; 5 &amp; 6 &gt; 2?<br>Thanks,<br>Luis</p>");
  });

  it("leaves editor markup and empty text as they are", () => {
    expect(toEditorHtml("<p>Already <strong>rich</strong></p>")).toBe("<p>Already <strong>rich</strong></p>");
    expect(toEditorHtml("  ")).toBe("");
    expect(toEditorHtml(null)).toBe("");
  });
});
