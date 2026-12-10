import { describe, expect, it } from "vitest";
import { aiAddress, aiCanListModels, aiFormComplete, aiKeepsSavedKey, filterAiModels, formatAiPrice, formatListDate, parseAiPrice } from "./ai-settings";
import type { AiProviderOption, SystemAiSettingsDto } from "../services/system-ai.service";

const options: AiProviderOption[] = [
  { id: "anthropic", defaultBaseUrl: null, baseUrlEditable: false, keyOptional: false },
  { id: "openai", defaultBaseUrl: "https://api.openai.com/v1", baseUrlEditable: false, keyOptional: false },
  { id: "ollama", defaultBaseUrl: "http://localhost:11434/v1", baseUrlEditable: true, keyOptional: true },
  { id: "openai-compatible", defaultBaseUrl: null, baseUrlEditable: true, keyOptional: true },
];
const saved: SystemAiSettingsDto = { provider: "openai-compatible", baseUrl: "https://llm.example.com/v1", model: "m", hasKey: true, keyUnreadable: false };

describe("aiAddress", () => {
  it("uses the provider's own address unless it can be changed", () => {
    expect(aiAddress(options[1], "https://elsewhere.example.com")).toBe("https://api.openai.com/v1");
    expect(aiAddress(options[2], "")).toBe("http://localhost:11434/v1");
    expect(aiAddress(options[3], " https://x.example.com/v1/ ")).toBe("https://x.example.com/v1");
    expect(aiAddress(options[3], "")).toBeNull();
  });
});

describe("aiKeepsSavedKey", () => {
  it("keeps the saved key only for the same provider and address", () => {
    expect(aiKeepsSavedKey(saved, options, "openai-compatible", "https://LLM.example.com/v1/")).toBe(true);
    expect(aiKeepsSavedKey(saved, options, "openai-compatible", "https://other.example.com/v1")).toBe(false);
    expect(aiKeepsSavedKey(saved, options, "openai", "")).toBe(false);
  });

  it("never keeps a key that can no longer be read", () => {
    expect(aiKeepsSavedKey({ ...saved, keyUnreadable: true }, options, "openai-compatible", "https://llm.example.com/v1")).toBe(false);
  });
});

describe("aiFormComplete", () => {
  it("needs a model, an address and a key unless the provider works without one", () => {
    expect(aiFormComplete(options[0], { baseUrl: "", model: "claude-haiku-5-5", apiKey: "" }, false)).toBe(false);
    expect(aiFormComplete(options[0], { baseUrl: "", model: "claude-haiku-5-5", apiKey: "" }, true)).toBe(true);
    expect(aiFormComplete(options[0], { baseUrl: "", model: " ", apiKey: "k" }, false)).toBe(false);
    expect(aiFormComplete(options[2], { baseUrl: "", model: "llama3.2", apiKey: "" }, false)).toBe(true);
    expect(aiFormComplete(options[3], { baseUrl: "", model: "m", apiKey: "" }, false)).toBe(false);
  });
});

describe("filterAiModels", () => {
  const models = [
    { id: "claude-sonnet-5-5", name: "Claude Sonnet 5.5" },
    { id: "claude-haiku-5-5", name: "Claude Haiku 5.5" },
    { id: "anthropic/claude-haiku-5-5", name: null },
    { id: "gpt-5", name: null },
  ];

  it("keeps the models holding every word, those starting with it first", () => {
    expect(filterAiModels(models, "haiku").map((m) => m.id)).toEqual(["claude-haiku-5-5", "anthropic/claude-haiku-5-5"]);
    expect(filterAiModels(models, "claude 5.5").map((m) => m.id)).toEqual(["claude-sonnet-5-5", "claude-haiku-5-5"]);
    expect(filterAiModels(models, "").length).toBe(4);
    expect(filterAiModels(models, "", 2).length).toBe(2);
  });
});

describe("aiCanListModels", () => {
  it("needs the address and a key the provider can use", () => {
    expect(aiCanListModels(options[0], { baseUrl: "", apiKey: "" }, false)).toBe(false);
    expect(aiCanListModels(options[0], { baseUrl: "", apiKey: "k" }, false)).toBe(true);
    expect(aiCanListModels(options[0], { baseUrl: "", apiKey: "" }, true)).toBe(true);
    expect(aiCanListModels(options[2], { baseUrl: "", apiKey: "" }, false)).toBe(true);
    expect(aiCanListModels(options[3], { baseUrl: "", apiKey: "" }, false)).toBe(false);
  });
});

describe("parseAiPrice", () => {
  it("reads a price with a dot or a comma, and empty as not set", () => {
    expect(parseAiPrice(" 0.125 ")).toBe(0.125);
    expect(parseAiPrice("2,5")).toBe(2.5);
    expect(parseAiPrice("0")).toBe(0);
    expect(parseAiPrice("")).toBeNull();
  });

  it("refuses what is not a price", () => {
    for (const bad of ["-1", "abc", "1.2.3", "1e3", "100001"]) expect(parseAiPrice(bad)).toBeUndefined();
  });
});

describe("formatAiPrice", () => {
  it("shows at least cents and the decimals the price has", () => {
    expect(formatAiPrice(5)).toBe("$5.00");
    expect(formatAiPrice(0.125)).toBe("$0.125");
    expect(formatAiPrice(0.01)).toBe("$0.01");
  });
});

describe("formatListDate", () => {
  it("writes the list's day as the reader does, whatever the time zone", () => {
    expect(formatListDate("2026-12-05", "en")).toBe("December 5, 2026");
    expect(formatListDate("check", "en")).toBe("check");
  });
});
