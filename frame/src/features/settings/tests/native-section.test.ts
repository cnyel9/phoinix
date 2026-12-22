import { expect, test } from "vitest";
import { handleNativeSection, highlighted, section } from "../lib/settings-state.svelte";

test("every settings page a menu or command names is the one that opens", () => {
  for (const id of [
    "general",
    "about",
    "shortcuts",
    "profiles",
    "newtab",
    "ai",
    "sites",
    "focus",
    "appearance",
    "tabs",
    "performance",
    "work",
    "skills",
    "memory",
    "mcp",
    "features",
    "search",
    "privacy",
  ]) {
    handleNativeSection(`settings.section.${id}`);
    expect(section()).toBe(id);
  }
  handleNativeSection("settings.section.unknown");
  expect(section()).toBe("privacy");
  // No account page in Phoinix: either deep-link spelling lands on General.
  for (const id of [
    "settings.section.account",
    "settings.section.account.credits",
    "settings.account",
    "settings.account.credits",
  ]) {
    handleNativeSection("settings.section.privacy");
    handleNativeSection(id);
    expect(section()).toBe("general");
  }
});

test("Search opens at Search whichever page Settings was last left on", () => {
  handleNativeSection("settings.section.appearance");
  handleNativeSection("settings.section.search");
  expect(section()).toBe("search");
});

test("a connection link decodes its service and a malformed link still opens Connections", () => {
  handleNativeSection("settings.section.connections.L%69near");
  expect(section()).toBe("mcp");
  expect(highlighted()).toBe("connection.linear");
  handleNativeSection("settings.section.connections.%E0%A4%A");
  expect(section()).toBe("mcp");
  expect(highlighted()).toBeNull();
});
