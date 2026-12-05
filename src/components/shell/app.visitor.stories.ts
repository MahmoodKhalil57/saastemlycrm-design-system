import preview from "#.storybook/preview";
import { html } from "lit";
import { expect, waitFor } from "storybook/test";
import type { MockConfig } from "../../lib/contracts/config.ts";
import { widgets } from "../../lib/widgets/widget.ts";
import { config, ready, withShell } from "../../../.storybook/fixtures/shell.ts";
import "./app.ts";

const visitorConfig = {
  ...config,
  admin: {
    ...config.admin,
    custom: { ...config.admin!.custom, visitors: ["manager"] },
    components: {
      views: {
        ...config.admin!.components!.views,
        dashboard: {
          Component: widgets({
            header: { heading: "Welcome" },
            widgets: [
              { title: "Your order", size: "full", render: () => [{ type: "text", text: "One coffee, one bun." }] },
              { title: "Opening hours", size: "full", render: () => [{ type: "text", text: "Every day, 8 to 5." }] },
            ],
          }),
        },
      },
    },
  },
} as unknown as MockConfig;

const meta = preview.type<{ args: { at: string } }>().meta({
  title: "Shell/App/Visitor",
  component: "dashboard-app",
  decorators: [withShell],
  parameters: { layout: "fullscreen", shell: { config: visitorConfig } },
  args: { at: "/" },
  render: () => html`<dashboard-app></dashboard-app>`,
});

export const Phone = meta.story({
  globals: { viewport: { value: "mobile1", isRotated: false } },
  play: async ({ canvas, canvasElement, userEvent }) => {
    await ready(canvasElement);
    await waitFor(() => expect(canvas.getByText("One coffee, one bun.")).toBeVisible());
    await waitFor(() => expect(canvas.getByText("Every day, 8 to 5.")).toBeVisible());
    await expect(canvasElement.querySelector("nav, aside, dashboard-command, dashboard-agent, ui-board")).toBeNull();
    await expect(canvas.queryByRole("separator")).toBeNull();
    const avatar = [...canvasElement.querySelectorAll("header ui-dropdown")].at(-1)!;
    await userEvent.click(avatar.querySelector("button")!);
    await waitFor(() => expect(canvas.getByText("Getting around")).toBeVisible());
    await userEvent.click(canvas.getByText("Getting around"));
    await waitFor(() => expect(canvas.getByText("Start here every morning.")).toBeVisible());
  },
});

export const Desktop = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await ready(canvasElement);
    await waitFor(() => expect(canvas.getByText("One coffee, one bun.")).toBeVisible());
    await expect(canvasElement.querySelector("nav, aside")).toBeNull();
  },
});
