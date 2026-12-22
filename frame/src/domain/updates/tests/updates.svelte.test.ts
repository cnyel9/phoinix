import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";

const native = vi.hoisted(() => ({
  status: vi.fn(),
  check: vi.fn(),
  relaunch: vi.fn(),
  autoCheck: "true",
}));
vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({
    updateStatus: native.status,
    updateCheck: native.check,
    updateRelaunch: native.relaunch,
  });
});
vi.mock("$domain/preferences", () => ({
  preferences: { value: () => native.autoCheck },
}));
vi.mock("$shared/ipc/native-events", () => ({
  events: { uiCommand: { listen: async () => () => {} } },
}));

const HOUR = 60 * 60 * 1000;
let page: EventTarget & { visibilityState: DocumentVisibilityState };

beforeEach(() => {
  vi.resetModules();
  vi.resetAllMocks();
  vi.useFakeTimers();
  native.autoCheck = "true";
  page = Object.assign(new EventTarget(), { visibilityState: "visible" as const });
  vi.stubGlobal("document", page);
});
afterEach(() => {
  vi.useRealTimers();
});

const load = () => import("../updates.svelte");

describe("Phoinix has no updater", () => {
  it("stays unavailable and never asks native, however long it runs", async () => {
    native.status.mockResolvedValue({ state: "ready", version: "9.9.9" });
    native.check.mockResolvedValue({ state: "upToDate" });
    const updates = await load();
    await updates.init();
    expect(updates.status()).toEqual({ state: "unavailable" });
    expect(updates.available()).toBe(false);

    await vi.advanceTimersByTimeAsync(24 * HOUR);
    page.dispatchEvent(new Event("visibilitychange"));
    await vi.advanceTimersByTimeAsync(HOUR);
    expect(updates.status()).toEqual({ state: "unavailable" });
    expect(native.status).not.toHaveBeenCalled();
    expect(native.check).not.toHaveBeenCalled();
    updates.dispose();
    expect(updates.status()).toEqual({ state: "unavailable" });
  });

  it("check and refresh are no-ops, and relaunch refuses", async () => {
    const updates = await load();
    await updates.init();
    await updates.check();
    await updates.refresh();
    expect(updates.status()).toEqual({ state: "unavailable" });
    await expect(updates.relaunch()).resolves.toBe(false);
    expect(updates.pendingRelaunch()).toBe(false);
    expect(native.check).not.toHaveBeenCalled();
    expect(native.relaunch).not.toHaveBeenCalled();
    updates.dispose();
  });
});
