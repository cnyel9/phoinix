import { afterEach, expect, test, vi } from "vitest";
import { page } from "vitest/browser";
import { render } from "vitest-browser-svelte";
import type { DownloadCall, UpdateStatus } from "$shared/ipc/bindings";
import { emitNativeEvent } from "$shared/testing/native-events";
import { runtime } from "$domain/runtime";
import { updates } from "$domain/updates";
import { updateNotices } from "$features/updates";
import UpdateLook from "./UpdateLook.svelte";

const native = vi.hoisted(() => ({
  status: { state: "ready", version: "1.0.2" } as UpdateStatus,
  stored: { "notice.seen-version": "1.0.0" } as Record<string, string>,
}));

const cleanup = { running: false, error: null };
const receiving = {
  id: "d1",
  revision: "1",
  created_at: "2026-10-04T10:00:00Z",
  filename: "Phoinix-1.0.2.dmg",
  source: "https://example.com",
  state: "receiving" as const,
  received: "48000000",
  total: "120000000",
  error: null,
  insecure: false,
};

vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({
    updateStatus: async () => native.status,
    aboutInfo: async () => ({ version: "1.0.1", os: "macOS 26.1.0", arch: "aarch64" }),
    settingGet: async (key: string) => native.stored[key] ?? null,
    settingSet: async () => ({ accepted: true, operation_id: null }),
    downloadCall: async (_profile: string, call: DownloadCall) =>
      call.kind === "updates"
        ? { kind: "updates" as const, entries: [receiving], removed: [], cleanup }
        : { kind: "page" as const, entries: [receiving], next: null, supported: true, cleanup },
    runCommand: async () => ({ accepted: true, operation_id: null }),
    toolsMenuPopup: async () => true,
    updateHighlights: async () => ({
      version: "1.0.1",
      items: [
        "Links to Zoom, Teams and Slack open in their apps",
        "Page dialogs show instead of answering for you",
        "Private windows close from one place",
      ],
    }),
  });
});

afterEach(() => {
  updateNotices.dispose();
  updates.dispose();
  runtime.dispose();
});

async function start(advisory: boolean) {
  await runtime.init();
  emitNativeEvent("runtimeStatusChanged", {
    restart_required: false,
    restart_reason: null,
    session_set_aside: false,
    user_content_degraded_scope_count: 0,
    security_advisories: advisory
      ? [{ kind: "update_recommended", update_target: "operating_system" }]
      : [],
  });
  await updates.init();
  await updateNotices.init();
}

async function shoot(target: HTMLElement, name: string) {
  for (const theme of ["dark", "light"]) {
    document.documentElement.dataset.theme = theme;
    await page.elementLocator(target).screenshot({
      path: `../../../../../target/update-ui/${name}-${theme}.png`,
    });
  }
  document.documentElement.dataset.theme = "dark";
}

// Rendered references for the foot of the column, in both themes, beside a
// download in progress and at rail width. Phoinix has no updater, so no
// update card, pill or glyph stands there whatever native reports.
test("a download sits above the dock with no update notice", async () => {
  await start(false);
  await page.viewport(420, 520);
  const screen = await render(UpdateLook, { props: { download: true } });
  await expect.element(screen.getByText("Phoinix-1.0.2.dmg")).toBeVisible();
  expect(screen.container.querySelector(".update-stack")).toBeNull();
  expect(screen.container.textContent).not.toContain("updated to");
  const dock = screen.container.querySelector(".dock")!;
  const download = screen.container.querySelector(".download-card")!;
  expect(download.getBoundingClientRect().bottom).toBeLessThanOrEqual(
    dock.getBoundingClientRect().top,
  );
  await new Promise((done) => setTimeout(done, 400));
  await shoot(screen.container, "column");
});

test("a platform advisory raises no security card", async () => {
  await start(true);
  await page.viewport(420, 520);
  const screen = await render(UpdateLook);
  expect(screen.container.querySelector(".update-stack")).toBeNull();
  await new Promise((done) => setTimeout(done, 400));
  await shoot(screen.container, "security");
});

test("no glyph at rail width", async () => {
  await start(false);
  await page.viewport(420, 520);
  const screen = await render(UpdateLook, { props: { compact: true } });
  expect(screen.container.querySelector(".update-plate")).toBeNull();
  await new Promise((done) => setTimeout(done, 400));
  await shoot(screen.container, "rail");
});
