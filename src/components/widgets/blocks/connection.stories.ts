import preview from "#.storybook/preview";
import { html } from "lit";
import { expect, fn } from "storybook/test";
import { blockContext, mountElement, type BlockArgs } from "../../../../.storybook/fixtures/widgets.ts";
import { setConnectors } from "../../../lib/base/connectors.ts";
import { renderBlocks } from "../registry.ts";
import "./connection.ts";

const meta = preview.type<{ args: BlockArgs }>().meta({
  args: { run: fn(), setParam: fn(), reload: fn(), mount: fn(mountElement) },
});

export const Registered = meta.story({
  name: "Provider with a connector",
  beforeEach: () => {
    setConnectors({
      github: {
        status: () => Promise.resolve({ connected: true, account: "@layla" }),
        connect: () => Promise.resolve({ connected: true }),
        disconnect: () => Promise.resolve(),
      },
    });
    return () => setConnectors(undefined);
  },
  render: (args) =>
    html`${renderBlocks([{ type: "connection", provider: "github", label: "GitHub" }], blockContext(args))}`,
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("Connected as @layla")).toBeVisible();
  },
});

export const Unregistered = meta.story({
  name: "Provider without a connector",
  render: (args) =>
    html`${renderBlocks([{ type: "connection", provider: "cloudflare", label: "Cloudflare" }], blockContext(args))}`,
  play: async ({ canvas }) => {
    await expect(await canvas.findByText("Connecting Cloudflare works in the desktop app.")).toBeVisible();
  },
});
