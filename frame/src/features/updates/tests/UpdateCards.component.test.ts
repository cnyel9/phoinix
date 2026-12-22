import { afterEach, beforeEach, expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import "$styles/global.css";
import type { RuntimeStatus, UpdateStatus } from "$shared/ipc/bindings";
import { emitNativeEvent } from "$shared/testing/native-events";
import { runtime } from "$domain/runtime";
import { updates } from "$domain/updates";
import { updateNotices } from "..";
import UpdateCards from "../components/UpdateCards.svelte";
import UpdateGlyph from "../components/UpdateGlyph.svelte";

const native = vi.hoisted(() => ({
  status: { state: "upToDate" } as UpdateStatus,
  stored: {} as Record<string, string>,
  about: vi.fn(async () => ({ version: "1.0.1", os: "macOS 26.1.0", arch: "aarch64" })),
  relaunch: vi.fn(async () => true),
  appRelaunch: vi.fn(async () => true),
  openUrl: vi.fn(async () => ({ accepted: true, operation_id: null })),
  softwareUpdate: vi.fn(async () => true),
  settingSet: vi.fn(async (_key: string, _value: string) => ({
    accepted: true,
    operation_id: null,
  })),
}));

vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({
    updateStatus: async () => native.status,
    updateRelaunch: native.relaunch,
    appRelaunch: native.appRelaunch,
    aboutInfo: native.about,
    settingGet: async (key: string) => native.stored[key] ?? null,
    settingSet: native.settingSet,
    browserOpenUrl: native.openUrl,
    openSoftwareUpdate: native.softwareUpdate,
    updateHighlights: async () => null,
  });
});

const clear: RuntimeStatus = {
  restart_required: false,
  restart_reason: null,
  session_set_aside: false,
  user_content_degraded_scope_count: 0,
  security_advisories: [],
};

async function start(
  status: UpdateStatus,
  stored: Record<string, string>,
  advisories: RuntimeStatus["security_advisories"] = [],
) {
  native.status = status;
  native.stored = stored;
  await runtime.init();
  emitNativeEvent("runtimeStatusChanged", { ...clear, security_advisories: advisories });
  await updates.init();
  await updateNotices.init();
}

beforeEach(() => {
  vi.clearAllMocks();
});
afterEach(() => {
  updateNotices.dispose();
  updates.dispose();
  runtime.dispose();
});

test("a first run only marks the version it started at", async () => {
  await start({ state: "upToDate" }, {});
  const screen = await render(UpdateCards);
  expect(native.settingSet).toHaveBeenCalledWith("notice.seen-version", "1.0.1");
  expect(screen.container.querySelector(".update-stack")).toBeNull();
});

test("Phoinix has no updater: no updated, security or waiting-update notice", async () => {
  for (const status of [
    { state: "upToDate" },
    { state: "ready", version: "1.0.2" },
    { state: "manualInstall", version: "1.0.2" },
    { state: "installing" },
  ] satisfies UpdateStatus[]) {
    await start(status, { "notice.seen-version": "1.0.0" }, [
      { kind: "update_recommended", update_target: "operating_system" },
      { kind: "update_recommended", update_target: "browser_runtime" },
    ]);
    const screen = await render(UpdateCards);
    const rail = await render(UpdateGlyph, { props: { onabout: () => {} } });
    expect(screen.container.querySelector(".update-stack")).toBeNull();
    expect(rail.container.querySelector(".update-plate")).toBeNull();
    expect(screen.container.textContent).not.toContain("updated to");
    await screen.unmount();
    await rail.unmount();
    updateNotices.dispose();
    updates.dispose();
    runtime.dispose();
  }
  expect(native.relaunch).not.toHaveBeenCalled();
  expect(native.openUrl).not.toHaveBeenCalled();
  expect(native.softwareUpdate).not.toHaveBeenCalled();
});

test("internal review notices never reach the sidebar", async () => {
  await start({ state: "upToDate" }, { "notice.seen-version": "1.0.1" }, [
    { kind: "review_overdue", update_target: "zephium" },
    { kind: "unreviewed_runtime", update_target: "zephium" },
  ]);
  const screen = await render(UpdateCards);
  expect(screen.container.querySelector(".update-stack")).toBeNull();
});

test("a set-aside session still speaks, and dismissing it is only for this launch", async () => {
  await start({ state: "unavailable" }, { "notice.seen-version": "1.0.1" });
  emitNativeEvent("runtimeStatusChanged", { ...clear, session_set_aside: true });
  const screen = await render(UpdateCards);
  await expect
    .element(screen.getByText("Your last tabs couldn’t be reopened"))
    .toBeVisible();
  await screen.getByRole("button", { name: "Dismiss" }).click();
  await expect.poll(() => screen.container.querySelector(".update-stack")).toBeNull();
});

test("a profile only a restart can trust raises a pill that restarts Phoinix", async () => {
  await start({ state: "upToDate" }, { "notice.seen-version": "1.0.1" });
  emitNativeEvent("runtimeStatusChanged", {
    ...clear,
    restart_required: true,
    restart_reason: "profile",
  });
  const screen = await render(UpdateCards);
  await screen.getByRole("button", { name: "Restart Phoinix" }).click();
  expect(native.appRelaunch).toHaveBeenCalledOnce();
  expect(native.relaunch).not.toHaveBeenCalled();
  expect(screen.getByRole("button", { name: /dismiss|close/i }).query()).toBeNull();
});
