import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import type { UpdateStatus } from "$shared/ipc/bindings";
import { emitNativeEvent } from "$shared/testing/native-events";
import { IS_MAC } from "$shared/platform";
import { preferences } from "$domain/preferences";
import { runtime } from "$domain/runtime";
import { updates } from "$domain/updates";
import * as notices from "$session/notice.svelte";
import { searchSettings } from "../lib/settings-model";
import AboutPage from "../components/sections/AboutPage.svelte";

const REPORT = vi.hoisted(() => "Phoinix diagnostics\nApp: Phoinix 1.0.1\nLog: 2 lines");

const native = vi.hoisted(() => ({
  os: "macOS 26.1.0" as string | null,
  status: { state: "upToDate" } as UpdateStatus,
  check: vi.fn(async (): Promise<UpdateStatus> => ({ state: "ready", version: "1.0.2" })),
  relaunch: vi.fn(async () => true),
  appRelaunch: vi.fn(async () => true),
  openUrl: vi.fn(async () => ({ accepted: true, operation_id: null })),
  softwareUpdate: vi.fn(async () => true),
  report: vi.fn(async (): Promise<string | null> => REPORT),
  logs: vi.fn(async () => true),
  resetSettings: vi.fn<() => Promise<boolean>>(),
  resetKeys: vi.fn(async () => true),
}));

vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({
    aboutInfo: async () =>
      native.os === null ? null : { version: "1.0.1", os: native.os, arch: "aarch64" },
    updateStatus: async () => native.status,
    updateCheck: native.check,
    updateRelaunch: native.relaunch,
    appRelaunch: native.appRelaunch,
    browserOpenUrl: native.openUrl,
    openSoftwareUpdate: native.softwareUpdate,
    diagnosticsReport: native.report,
    diagnosticsShowLogs: native.logs,
    keymapReset: native.resetKeys,
  });
});

vi.mock("$domain/preferences", () => ({
  preferences: {
    value: (key: string) => ({ "updates.auto-check": "true" })[key],
    aiEnabled: () => true,
    enabled: () => true,
    unread: () => false,
    resetAll: native.resetSettings,
    saving: () => false,
    saveFailed: () => false,
    set: vi.fn().mockResolvedValue(undefined),
  },
}));

beforeEach(async () => {
  vi.clearAllMocks();
  native.os = "macOS 26.1.0";
  await runtime.init();
});
afterEach(() => {
  updates.dispose();
  runtime.dispose();
});

test("a failed preference reset leaves keyboard shortcuts alone until retry", async () => {
  native.resetSettings.mockResolvedValueOnce(false).mockResolvedValueOnce(true);
  const screen = await render(AboutPage);
  const reset = async () => {
    await screen.getByRole("button", { name: "Reset…" }).click();
    await screen.getByRole("button", { name: "Reset Settings" }).click();
  };
  await reset();
  await expect
    .element(screen.getByText("Some settings could not be reset. Try again."))
    .toBeVisible();
  expect(native.resetKeys).not.toHaveBeenCalled();
  await reset();
  await expect.element(screen.getByText("Settings are back to how Phoinix ships.")).toBeVisible();
  expect(native.resetKeys).toHaveBeenCalledExactlyOnceWith(null);
});

test("About shows the version and no updater controls", async () => {
  native.status = { state: "ready", version: "1.0.2" };
  const screen = await render(AboutPage);
  await expect.element(screen.getByText("Version 1.0.1")).toBeVisible();
  for (const name of ["Check now", "Relaunch to update", "Release Notes", "Download and install manually"]) {
    expect(screen.getByRole("button", { name }).query()).toBeNull();
  }
  expect(
    screen.getByRole("switch", { name: "Check for updates automatically" }).query(),
  ).toBeNull();
  expect(screen.container.textContent).not.toContain("up to date");
  expect(native.check).not.toHaveBeenCalled();
  expect(native.relaunch).not.toHaveBeenCalled();
});

test("a system behind on security updates is explained in About", async () => {
  native.status = { state: "upToDate" };
  emitNativeEvent("runtimeStatusChanged", {
    restart_required: false,
    restart_reason: null,
    session_set_aside: false,
    user_content_degraded_scope_count: 0,
    security_advisories: [
      { kind: "review_overdue", update_target: "zephium" },
      { kind: "update_recommended", update_target: "operating_system" },
    ],
  });
  const screen = await render(AboutPage);
  await expect.element(screen.getByText("Install them to keep browsing safely.")).toBeVisible();
  expect(screen.container.textContent).not.toContain("review");
  if (IS_MAC) {
    await screen.getByRole("button", { name: "Open Software Update" }).click();
    expect(native.softwareUpdate).toHaveBeenCalledOnce();
  }
});

test("settings search finds diagnostics and reset, never update controls", () => {
  const targets = (query: string) => searchSettings(query).map((result) => result.target);
  expect(targets("diagnostics")).toContain("about.diagnostics");
  expect(targets("updates automatically")).not.toContain("updates.auto-check");
  expect(targets("new version")).not.toContain("about.updates");
});

test("the links open Phoinix's repository and issues in a tab", async () => {
  native.status = { state: "upToDate" };
  const screen = await render(AboutPage);
  const links = screen.getByRole("navigation", { name: "Phoinix on the web" });
  for (const [name, url] of [
    ["GitHub", "https://github.com/cnyel9/phoinix"],
    ["Issues", "https://github.com/cnyel9/phoinix/issues"],
  ] as const) {
    await links.getByRole("link", { name }).click();
    expect(native.openUrl).toHaveBeenLastCalledWith(url, true);
  }
  for (const name of ["Website", "Docs", "Help", "Discord", "YouTube"]) {
    expect(links.getByRole("link", { name }).query()).toBeNull();
  }
});

/** What the clipboard does: the item's text is awaited, and a failure there rejects the write. */
async function acceptingWrite(items: ClipboardItems) {
  await items[0]?.getType("text/plain");
}

test("one click copies the diagnostics, and the preview shows the same text", async () => {
  native.status = { state: "upToDate" };
  notices.dismiss(notices.notice()?.id ?? 0);
  const write = vi.spyOn(navigator.clipboard, "write").mockImplementation(acceptingWrite);
  const screen = await render(AboutPage);

  await screen.getByRole("button", { name: "Show What Is Copied" }).click();
  await expect
    .element(screen.getByRole("textbox", { name: "Diagnostic information" }))
    .toHaveValue(REPORT);

  await screen.getByRole("button", { name: "Copy Diagnostics" }).click();
  await vi.waitFor(() => expect(write).toHaveBeenCalledOnce());
  const item = write.mock.calls[0]?.[0][0];
  expect(await (await item?.getType("text/plain"))?.text()).toBe(REPORT);
  await vi.waitFor(() =>
    expect(notices.notice()?.text).toBe("Copied. Paste it into your GitHub issue."),
  );
  expect(native.report).toHaveBeenCalledTimes(2);

  await screen.getByRole("button", { name: "Hide" }).click();
  expect(screen.getByRole("textbox", { name: "Diagnostic information" }).query()).toBeNull();
});

test("a clipboard that refuses the rich write is tried again as text", async () => {
  native.status = { state: "upToDate" };
  notices.dismiss(notices.notice()?.id ?? 0);
  vi.spyOn(navigator.clipboard, "write").mockRejectedValue(
    new DOMException("no", "NotAllowedError"),
  );
  const writeText = vi.spyOn(navigator.clipboard, "writeText").mockResolvedValue();
  const screen = await render(AboutPage);
  await screen.getByRole("button", { name: "Copy Diagnostics" }).click();
  await vi.waitFor(() => expect(writeText).toHaveBeenCalledWith(REPORT));
  await vi.waitFor(() => expect(notices.notice()?.text).toContain("Copied."));
});

test("a clipboard that refuses everything leaves the text to copy by hand", async () => {
  native.status = { state: "upToDate" };
  notices.dismiss(notices.notice()?.id ?? 0);
  vi.spyOn(navigator.clipboard, "write").mockRejectedValue(
    new DOMException("no", "NotAllowedError"),
  );
  vi.spyOn(navigator.clipboard, "writeText").mockRejectedValue(
    new DOMException("no", "NotAllowedError"),
  );
  const screen = await render(AboutPage);
  await screen.getByRole("button", { name: "Copy Diagnostics" }).click();
  await expect
    .element(screen.getByText("Couldn’t copy. Select the text below and copy it yourself."))
    .toBeVisible();
  await expect
    .element(screen.getByRole("textbox", { name: "Diagnostic information" }))
    .toHaveValue(REPORT);
  expect(notices.notice()).toBeNull();
});

test("diagnostics that cannot be read say so and can be tried again", async () => {
  native.status = { state: "upToDate" };
  notices.dismiss(notices.notice()?.id ?? 0);
  native.report.mockResolvedValueOnce(null);
  vi.spyOn(navigator.clipboard, "write").mockImplementation(acceptingWrite);
  const screen = await render(AboutPage);
  await screen.getByRole("button", { name: "Copy Diagnostics" }).click();
  await expect.element(screen.getByText("Couldn’t read the diagnostics. Try again.")).toBeVisible();
  expect(notices.notice()).toBeNull();
  await screen.getByRole("button", { name: "Copy Diagnostics" }).click();
  await vi.waitFor(() => expect(notices.notice()?.text).toContain("Copied."));
  expect(screen.getByText("Couldn’t read the diagnostics. Try again.").query()).toBeNull();
});

test("the log folder opens from About, and settings search finds both actions", async () => {
  native.status = { state: "upToDate" };
  const screen = await render(AboutPage);
  await screen.getByRole("button", { name: "Show Log Folder" }).click();
  expect(native.logs).toHaveBeenCalledOnce();
  expect(searchSettings("bug report").map((result) => result.target)).toContain(
    "about.diagnostics",
  );
});

test("a restart the runtime waits on is offered in About, even without updates", async () => {
  native.status = { state: "unavailable" };
  emitNativeEvent("runtimeStatusChanged", {
    restart_required: true,
    restart_reason: "runtime_update",
    session_set_aside: false,
    user_content_degraded_scope_count: 0,
    security_advisories: [],
  });
  const screen = await render(AboutPage);
  await expect.element(screen.getByText("Restart needed")).toBeVisible();
  await expect
    .element(screen.getByText("A newer WebView2 is installed.", { exact: false }))
    .toBeVisible();
  await screen.getByRole("button", { name: "Restart to finish updating" }).click();
  expect(native.appRelaunch).toHaveBeenCalledOnce();
  expect(native.relaunch).not.toHaveBeenCalled();
});
