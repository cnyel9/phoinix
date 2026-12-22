import { expect, test, vi } from "vitest";
import { render } from "vitest-browser-svelte";
import "$styles/global.css";
import AboutLinks from "../components/about/AboutLinks.svelte";

const native = vi.hoisted(() => ({ open: vi.fn(async () => true) }));

vi.mock("$shared/platform", () => ({ IS_MAC: false, IS_WINDOWS: true }));
vi.mock("$shared/ipc/bindings", async () => {
  const { mockBindings } = await import("$shared/testing/bindings");
  return mockBindings({ browserOpenUrl: native.open as never });
});

test("on Windows too, About links only the Phoinix repository and its issues", async () => {
  const screen = await render(AboutLinks);
  await screen.getByRole("link", { name: "GitHub", exact: true }).click();
  expect(native.open).toHaveBeenLastCalledWith("https://github.com/cnyel9/phoinix", true);
  await screen.getByRole("link", { name: "Issues", exact: true }).click();
  expect(native.open).toHaveBeenLastCalledWith("https://github.com/cnyel9/phoinix/issues", true);
  for (const name of ["Website", "Docs", "Help", "Discord", "YouTube"]) {
    expect(screen.getByRole("link", { name }).query()).toBeNull();
  }
});
