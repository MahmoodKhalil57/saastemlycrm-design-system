import preview from "#.storybook/preview";
import { html } from "lit";
import { expect } from "storybook/test";
import "./state-diagram.ts";
import type { DiagramState, DiagramTransition } from "./state-diagram.ts";

const states: DiagramState[] = [
  { id: "Pending", initial: true },
  { id: "Approved 1 of 2" },
  { id: "Approved", final: true },
  { id: "Rejected", final: true },
];

const transitions: DiagramTransition[] = [
  { from: "Pending", to: "Approved 1 of 2", label: "First approval" },
  { from: "Approved 1 of 2", to: "Approved", label: "Second approval", guard: "another approver" },
  { from: "Pending", to: "Rejected", label: "Reject" },
  { from: "Approved 1 of 2", to: "Rejected", label: "Reject" },
];

const meta = preview.meta({
  component: "ui-state-diagram",
  parameters: { canvas: "column" },
  args: { states, transitions, current: "", label: "Approval workflow" },
  argTypes: {
    states: { control: "object" },
    transitions: { control: "object" },
    current: { control: "text", description: "Highlights the state a record is in." },
    label: { control: "text" },
  },
  render: (args) =>
    html`<ui-state-diagram
      .states=${args.states}
      .transitions=${args.transitions}
      current=${args.current}
      label=${args.label}
    ></ui-state-diagram>`,
});

export const Workflow = meta.story({
  play: async ({ canvas, canvasElement }) => {
    await expect(canvas.getByRole("figure", { name: "Approval workflow" })).toBeVisible();
    const nodes = [...canvasElement.querySelectorAll<HTMLElement>("[data-state]")].map((n) => n.dataset.state);
    await expect(nodes).toEqual(["Pending", "Approved 1 of 2", "Approved", "Rejected"]);
    await expect(canvas.getByText("Second approval")).toBeInTheDocument();
    await expect(canvas.getByText("when another approver")).toBeInTheDocument();
    await expect(
      canvas.getByText("Approved 1 of 2 → Approved: Second approval, when another approver"),
    ).toBeInTheDocument();
    await expect(canvasElement.querySelectorAll("path[marker-end]")).toHaveLength(transitions.length + 1);
  },
});

export const CurrentState = meta.story({
  name: "Current state",
  args: { current: "Approved 1 of 2" },
  play: async ({ canvas, canvasElement }) => {
    const node = canvasElement.querySelector<HTMLElement>('[data-state="Approved 1 of 2"]')!;
    await expect(node.className).toContain("bg-primary-container");
    await expect(canvasElement.querySelector('[data-state="Pending"]')!.className).toContain("bg-surface-container");
    await expect(canvas.getByText("Current state: Approved 1 of 2")).toBeInTheDocument();
  },
});

export const Unreachable = meta.story({
  args: {
    states: [...states, { id: "Archived", final: true }],
    label: "Approval workflow with a state nothing leads to",
  },
  play: async ({ canvasElement }) => {
    await expect(canvasElement.querySelector('[data-state="Archived"]')!.className).toContain("border-dashed");
    await expect(canvasElement.querySelector('[data-state="Approved"]')!.className).not.toContain("border-dashed");
  },
});

export const RightToLeft = meta.story({
  name: "Right to left",
  args: {
    states: [
      { id: "Pending", label: "قيد الانتظار", initial: true },
      { id: "Approved", label: "معتمد", final: true },
    ],
    transitions: [{ from: "Pending", to: "Approved", label: "اعتماد" }],
    label: "سير الاعتماد",
  },
  render: (args) =>
    html`<div dir="rtl">
      <ui-state-diagram
        .states=${args.states}
        .transitions=${args.transitions}
        current=${args.current}
        label=${args.label}
      ></ui-state-diagram>
    </div>`,
  play: async ({ canvasElement }) => {
    const box = (id: string) =>
      canvasElement.querySelector(`[data-state="${id}"]`)!.closest("foreignObject")!.getAttribute("x");
    await expect(Number(box("Pending"))).toBeGreaterThan(Number(box("Approved")));
  },
});
