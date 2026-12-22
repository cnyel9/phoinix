import { expect, test } from "vitest";
import { searchProvider } from "../lib/search-provider";

test("a citation names OpenAI's search, or the model's own provider searching natively", () => {
  expect(searchProvider("open_ai", "gpt-6-luna")).toEqual({
    provider: "OpenAI web search",
    model: "gpt-6-luna",
  });
  expect(searchProvider("native", "anthropic/claude-haiku-4-5-20251001")).toEqual({
    provider: "Anthropic",
    model: "claude-haiku-4-5-20251001",
  });
  // Legacy hosted ids and the person's own server both read as Custom;
  // a 9Router citation names 9Router.
  expect(searchProvider("native", "zephium/zr_quick")).toEqual({
    provider: "Custom",
    model: "zr_quick",
  });
  expect(searchProvider("native", "compatible/my-model")).toEqual({
    provider: "Custom",
    model: "my-model",
  });
  expect(searchProvider("native", "nine_router/my-model")).toEqual({
    provider: "9Router",
    model: "my-model",
  });
  expect(searchProvider("native", "mystery-model").provider).toBe("the model's provider");
});

test("a browser search's citation names the person's engine and its results page", () => {
  expect(searchProvider("browser", "duckduckgo")).toEqual({
    provider: "DuckDuckGo",
    model: "its results page",
  });
  expect(searchProvider("browser", "custom").provider).toBe("your search engine");
});
