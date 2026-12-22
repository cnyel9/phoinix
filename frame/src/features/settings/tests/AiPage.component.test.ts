import "$styles/global.css";
import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import { page, userEvent } from "vitest/browser";
import type { WorkLocalServerV1, WorkMoreModelsV1_Serialize } from "$shared/ipc/bindings";
import { PROFILE, models } from "$shared/testing/work-models";
import { compatiblePresets } from "$domain/ai";
import { emitNativeEvent } from "$shared/testing/native-events";
import AiPage from "../components/sections/AiPage.svelte";

vi.mock("$domain/tabs", () => ({
  tabs: { profile: () => ({ id: "00000000000000000000000001", kind: "regular" }) },
}));
const native = vi.hoisted(() => ({
  read: vi.fn(),
  set: vi.fn(),
  test: vi.fn(),
  choose: vi.fn(),
  account: vi.fn(),
  local: vi.fn(async () => [] as WorkLocalServerV1[]),
  endpoint: vi.fn(),
  more: vi.fn(async (): Promise<WorkMoreModelsV1_Serialize> => ({
    provider: "compatible",
    entries: [],
    fault: null,
  })),
}));
vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({
    workModels: native.read,
    workSetProviderKey: native.set,
    workTestProviderKey: native.test,
    workChooseModel: native.choose,
    accountGet: native.account,
    workLocalServers: native.local,
    workSetModelEndpoint: native.endpoint,
    workMoreModels: native.more,
    voiceStatus: async () => ({
      version: 1,
      engines: ["on_device", "open_ai"],
      chosen: null,
      effective: "on_device",
      language: null,
      languages: ["en-US"],
      on_device: "en_US",
      microphone: "granted",
    }),
    workDecisionPreference: async () => ({
      version: 1,
      profile: PROFILE,
      choice: "recommended",
      effective: "standard",
      typesafe_key_present: false,
      error: null,
    }),
  });
});

function deferred<T>() {
  let resolve!: (value: T) => void;
  const promise = new Promise<T>((done) => {
    resolve = done;
  });
  return { promise, resolve };
}

async function renderCustomEditor() {
  await page.viewport(1100, 1200);
  native.read.mockResolvedValue(models({}));
  const screen = await render(AiPage);
  await screen.getByRole("button", { name: "Set up", exact: true }).click();
  return screen;
}

test("Custom server presets fill the address and expose their model hints", async () => {
  const screen = await renderCustomEditor();
  const group = screen.getByRole("group", { name: "Suggested servers" });
  expect(group.getByRole("button").elements()).toHaveLength(compatiblePresets.length);

  for (const preset of compatiblePresets) {
    const button = group.getByRole("button", { name: preset.label, exact: true });
    await expect.element(button).toHaveAttribute("title", preset.models.join(", "));
    await button.click();
    await expect.element(screen.getByLabelText("Server address")).toHaveValue(preset.base);
    await expect.element(button).toHaveAttribute("aria-pressed", "true");
    for (const other of compatiblePresets.filter((row) => row.base !== preset.base)) {
      await expect
        .element(group.getByRole("button", { name: other.label, exact: true }))
        .toHaveAttribute("aria-pressed", "false");
    }
  }
});

test("changing a Custom server address or preset clears the draft key", async () => {
  const screen = await renderCustomEditor();
  const address = screen.getByLabelText("Server address");
  const secret = screen.getByLabelText("API key, if the server needs one");
  const first = compatiblePresets[0]!;
  const second = compatiblePresets[1]!;

  await screen.getByRole("button", { name: first.label, exact: true }).click();
  await secret.fill("draft-before-manual-edit");
  await address.fill("https://unlisted.example/v1");
  await expect.element(secret).toHaveValue("");
  for (const preset of compatiblePresets) {
    await expect
      .element(screen.getByRole("button", { name: preset.label, exact: true }))
      .toHaveAttribute("aria-pressed", "false");
  }

  await secret.fill("draft-before-preset");
  await screen.getByRole("button", { name: second.label, exact: true }).click();
  await expect.element(address).toHaveValue(second.base);
  await expect.element(secret).toHaveValue("");
});

test("an async save keeps its endpoint/key pair and preserves edits made while pending", async () => {
  const screen = await renderCustomEditor();
  const first = compatiblePresets[0]!;
  const second = compatiblePresets[1]!;
  const address = screen.getByLabelText("Server address");
  const secret = screen.getByLabelText("API key, if the server needs one");
  const endpoint = deferred<ReturnType<typeof models>>();
  native.endpoint.mockReturnValue(endpoint.promise);
  native.set.mockResolvedValue(models({ base: first.base, keys: { compatible: "valid" } }));

  await screen.getByRole("button", { name: first.label, exact: true }).click();
  await secret.fill("key-for-first-endpoint");
  const save = screen.getByRole("button", { name: "Save", exact: true });
  await save.click();
  await expect.poll(() => native.endpoint.mock.calls.length).toBe(1);
  expect(native.endpoint).toHaveBeenCalledWith(PROFILE, first.base);

  await screen.getByRole("button", { name: second.label, exact: true }).click();
  await secret.fill("key-for-second-endpoint");
  endpoint.resolve(models({ base: first.base }));

  await expect.poll(() => native.set.mock.calls.length).toBe(1);
  expect(native.set).toHaveBeenCalledWith(PROFILE, "compatible", "key-for-first-endpoint");
  expect(native.set).not.toHaveBeenCalledWith(PROFILE, "compatible", "key-for-second-endpoint");
  await expect.element(save).toBeEnabled();
  await expect.element(address).toHaveValue(second.base);
  await expect.element(secret).toHaveValue("key-for-second-endpoint");
  await expect.element(save).toBeVisible();
});

test("9Router without a key is a needs-key state, not usable", async () => {
  await page.viewport(1100, 1200);
  native.read.mockResolvedValue(models({ base: "http://127.0.0.1:20128/v1" }));
  const screen = await render(AiPage);
  await expect
    .element(screen.getByText("9Router needs an API key", { exact: false }).first())
    .toBeVisible();
  // Manual model is shown for the configured server but cannot apply yet.
  const manual = screen.getByLabelText("Manual model ID");
  await manual.fill("my-model");
  await expect.element(screen.getByRole("button", { name: "Use model" })).toBeDisabled();
  expect(native.choose).not.toHaveBeenCalled();
});

test("Escape leaves the compatible server draft intact during composition", async () => {
  native.read.mockResolvedValue(models({}));
  const screen = await render(AiPage);
  await screen.getByRole("button", { name: "Set up", exact: true }).click();
  const address = screen.getByLabelText("Server address", { exact: true });
  await address.fill("https://example.com/v1");

  const escape = new KeyboardEvent("keydown", {
    key: "Escape",
    bubbles: true,
    cancelable: true,
    keyCode: 229,
  });
  expect(address.element().dispatchEvent(escape)).toBe(true);
  await expect.element(address).toHaveValue("https://example.com/v1");

  await userEvent.keyboard("{Escape}");
  await expect.element(address).not.toBeInTheDocument();
});

test("a manual model id is chosen natively for every role and shown as effective", async () => {
  await page.viewport(1100, 1200);
  const base = "http://127.0.0.1:20128/v1";
  const view = {
    ...models({ base, keys: { compatible: "valid" } }),
    chosen: { lead: "compatible/my-model", page: "compatible/my-model", light: "compatible/my-model" },
    effective: { lead: "compatible/my-model", page: "compatible/my-model", light: "compatible/my-model" },
  };
  native.read.mockResolvedValue(models({ base, keys: { compatible: "valid" } }));
  native.choose.mockResolvedValue(view);
  const screen = await render(AiPage);
  await screen.getByLabelText("Manual model ID").fill("my-model");
  await screen.getByRole("button", { name: "Use model" }).click();
  await expect.poll(() => native.choose.mock.calls.length).toBe(3);
  expect(native.choose.mock.calls).toEqual([
    [PROFILE, "page", "compatible/my-model"],
    [PROFILE, "lead", "compatible/my-model"],
    [PROFILE, "light", "compatible/my-model"],
  ]);
  // The native chosen/effective view is what the role controls show, even
  // though the endpoint listing never named this model.
  await expect.element(screen.getByText("my-model").first()).toBeVisible();
  await expect.element(screen.getByLabelText("Manual model ID")).toHaveValue("");
});

test("a refused manual choice keeps the id and reports the failure", async () => {
  await page.viewport(1100, 1200);
  const view = models({ base: "http://localhost:11434/v1" });
  native.read.mockResolvedValue(view);
  native.choose.mockReset().mockResolvedValue({ ...view, fault: "invalid" });
  const screen = await render(AiPage);
  await screen.getByLabelText("Manual model ID").fill("nope");
  await screen.getByRole("button", { name: "Use model" }).click();
  await expect.element(screen.getByRole("alert").first()).toHaveTextContent("couldn’t be changed");
  await expect.element(screen.getByLabelText("Manual model ID")).toHaveValue("nope");
});

test("Settings AI exposes Jev setup beside the regular model controls with honest fallback", async () => {
  await page.viewport(1100, 1200);
  native.read.mockResolvedValue(models({ keys: { open_ai: "set" }, lead: "openai/gpt-6-sol" }));
  const screen = await render(AiPage);
  await expect.element(screen.getByRole("button", { name: "Add Jev key" })).toBeVisible();
  await expect.element(screen.getByRole("radio", { name: "Recommended" })).toBeChecked();
  await expect.element(screen.getByText("Active: Standard")).toBeVisible();
  await expect.element(screen.getByRole("heading", { name: "Work", exact: true })).toBeVisible();
});

test("no account or hosted group is offered, only the custom server", async () => {
  await page.viewport(1100, 1200);
  native.read.mockResolvedValue(models({}));
  const screen = await render(AiPage);
  await expect.element(screen.getByText("Custom server")).toBeVisible();
  expect(screen.getByRole("button", { name: /Sign in/u }).query()).toBeNull();
  expect(screen.getByText("Phoinix AI", { exact: true }).query()).toBeNull();
  expect(native.account).not.toHaveBeenCalled();
});

test("a model server already running here is one click away", async () => {
  await page.viewport(1100, 1400);
  native.read.mockResolvedValue(models({}));
  native.local.mockResolvedValue([
    { kind: "nine_router", base: "http://127.0.0.1:20128/v1", models: 5 },
    { kind: "ollama", base: "http://localhost:11434/v1", models: 3 },
  ]);
  native.endpoint.mockResolvedValue(models({ base: "http://127.0.0.1:20128/v1" }));
  const screen = await render(AiPage);
  await screen.getByRole("button", { name: "Use 9Router on this computer" }).click();
  expect(native.endpoint).toHaveBeenCalledWith(PROFILE, "http://127.0.0.1:20128/v1");
  await expect
    .element(screen.getByText("9Router needs an API key", { exact: false }).first())
    .toBeVisible();
});

test("a custom server is asked for its models once per address, even when it has none", async () => {
  await page.viewport(1100, 1200);
  native.more.mockReset();
  native.read.mockResolvedValue(models({ base: "http://localhost:11434/v1" }));
  for (const answer of [
    { provider: "compatible", entries: [], fault: null },
    { provider: "compatible", entries: [], fault: "unreachable" },
  ] satisfies WorkMoreModelsV1_Serialize[]) {
    native.more.mockReset();
    native.more.mockResolvedValue(answer);
    const screen = await render(AiPage);
    await expect.element(screen.getByText("http://localhost:11434/v1")).toBeVisible();
    await new Promise((settle) => setTimeout(settle, 400));
    expect(native.more).toHaveBeenCalledTimes(1);
    emitNativeEvent("workModelsChanged", { version: 1 });
    await new Promise((settle) => setTimeout(settle, 200));
    expect(native.more).toHaveBeenCalledTimes(1);
    screen.unmount();
  }
  native.more.mockReset();
  native.more.mockResolvedValue({ provider: "compatible", entries: [], fault: null });
  const screen = await render(AiPage);
  await expect.poll(() => native.more.mock.calls.length).toBe(1);
  native.read.mockResolvedValue(models({ base: "http://localhost:1234/v1" }));
  emitNativeEvent("workModelsChanged", { version: 1 });
  await expect.poll(() => native.more.mock.calls.length).toBe(2);
  screen.unmount();
});
