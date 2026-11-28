import preview from "#.storybook/preview";
import { html } from "lit";
import { expect, fn } from "storybook/test";
import { blockContext, mountElement, type BlockArgs } from "../../../../.storybook/fixtures/widgets.ts";
import { renderBlocks } from "../registry.ts";
import type { ViewBlocks } from "../../../lib/widgets/schema.ts";
import "./machine.ts";

const meta = preview.type<{ args: BlockArgs }>().meta({
  args: { run: fn(), setParam: fn(), reload: fn(), mount: fn(mountElement) },
});

const approval: ViewBlocks["machine"] = {
  type: "machine",
  label: "Approval workflow",
  states: [
    { id: "Pending", label: "Pending", initial: true },
    { id: "Approved 1 of 2", label: "Approved 1 of 2" },
    { id: "Approved", label: "Approved", final: true },
    { id: "Rejected", label: "Rejected", final: true },
  ],
  transitions: [
    { from: "Pending", to: "Approved 1 of 2", label: "Approve" },
    { from: "Approved 1 of 2", to: "Approved", label: "Approve", guard: "another approver" },
    { from: "Pending", to: "Rejected", label: "Reject" },
    { from: "Approved 1 of 2", to: "Rejected", label: "Reject" },
  ],
};

export const Workflow = meta.story({
  render: (args) => html`${renderBlocks([approval], blockContext(args))}`,
  play: async ({ canvas }) => {
    await expect(canvas.getByRole("figure", { name: "Approval workflow" })).toBeVisible();
    await expect(canvas.getByText("when another approver")).toBeInTheDocument();
  },
});

export const WhereARecordIs = meta.story({
  name: "Where a record is",
  render: (args) => html`${renderBlocks([{ ...approval, current: "Approved 1 of 2" }], blockContext(args))}`,
  play: async ({ canvas }) => {
    await expect(canvas.getByText("Current state: Approved 1 of 2")).toBeInTheDocument();
  },
});
