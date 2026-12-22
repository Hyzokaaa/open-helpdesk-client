import { describe, expect, it } from "vitest";
import { mentionMarkup, replaceMentions } from "./mention-markup";
import { htmlToText } from "./rich-text";
import { renderMentions } from "@modules/ticket/domain/render-mentions";

describe("Mention markup", () => {
  it("escapes ] and \\ in a name, so a team called \"Level 2 [EU]\" is still one mention", () => {
    const markup = mentionMarkup("Level 2 [EU]", "team:t-1");
    expect(markup).toBe("@[Level 2 [EU\\]](team:t-1)");
    expect(replaceMentions(`ask ${markup} now`, (name, id) => `<${name}|${id}>`)).toBe("ask <Level 2 [EU]|team:t-1> now");
    expect(replaceMentions(mentionMarkup("back\\slash", "u-1"), (name) => name)).toBe("back\\slash");
  });

  it("reads comments written before escapes the same", () => {
    expect(replaceMentions("cc @[Bob B](u-bob) and @[Level 1](team:t-1)", (name, id) => `${name}=${id}`)).toBe("cc Bob B=u-bob and Level 1=team:t-1");
  });

  it("is read the same in text and on the ticket page", () => {
    const content = `<p>ask ${mentionMarkup("Level 2 [EU]", "team:t-1")}</p>`;
    expect(htmlToText(content)).toBe("ask @Level 2 [EU]");
    expect(renderMentions(content, [])).toContain(">@Level 2 [EU]</span>");
  });
});
