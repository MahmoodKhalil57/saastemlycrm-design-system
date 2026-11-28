import { describe, expect, it } from "vite-plus/test";
import { NODE, layoutDiagram, ranksOf, type DiagramState, type DiagramTransition } from "./state-diagram";

const states: DiagramState[] = [
  { id: "Pending", initial: true },
  { id: "Approved 1 of 2" },
  { id: "Approved", final: true },
  { id: "Rejected", final: true },
  { id: "Archived" },
];
const transitions: DiagramTransition[] = [
  { from: "Pending", to: "Approved 1 of 2", label: "First approval" },
  { from: "Approved 1 of 2", to: "Approved", label: "Second approval", guard: "differentApprover" },
  { from: "Pending", to: "Rejected", label: "Reject" },
  { from: "Approved 1 of 2", to: "Rejected", label: "Reject" },
  { from: "Rejected", to: "Pending", label: "Reopen" },
];

describe("ranksOf", () => {
  it("ranks each state by its shortest distance from the initial state", () => {
    expect(Object.fromEntries(ranksOf(states, transitions))).toEqual({
      Pending: 0,
      "Approved 1 of 2": 1,
      Rejected: 1,
      Approved: 2,
      Archived: 3,
    });
  });

  it("starts from the first state when none is initial, and is empty for no states", () => {
    expect(ranksOf([{ id: "A" }, { id: "B" }], [{ from: "A", to: "B", label: "go" }]).get("B")).toBe(1);
    expect(ranksOf([], []).size).toBe(0);
  });
});

describe("layoutDiagram", () => {
  const layout = layoutDiagram(states, transitions);
  const at = (id: string) => layout.states.find((s) => s.id === id)!;

  it("places ranks in columns and keeps the defined order in a column", () => {
    expect(at("Pending").x).toBe(NODE.pad);
    expect(at("Approved 1 of 2").x).toBe(NODE.pad + NODE.width + NODE.gapX);
    expect([at("Approved 1 of 2").row, at("Rejected").row]).toEqual([0, 1]);
    expect(at("Rejected").y).toBe(NODE.pad + NODE.height + NODE.gapY);
  });

  it("marks states the initial state cannot reach", () => {
    expect(layout.states.filter((s) => !s.reachable).map((s) => s.id)).toEqual(["Archived"]);
  });

  it("draws only transitions that go back or sideways below the states", () => {
    expect(layout.transitions.filter((t) => t.back).map((t) => `${t.from}→${t.to}`)).toEqual([
      "Approved 1 of 2→Rejected",
      "Rejected→Pending",
    ]);
    const floor = Math.max(...layout.states.map((s) => s.y + NODE.height));
    const back = layout.transitions.find((t) => t.back)!;
    expect(back.labelY).toBeGreaterThan(floor);
    expect(layout.height).toBeGreaterThan(floor + NODE.pad);
  });

  it("fits every state inside the drawing", () => {
    for (const s of layout.states) {
      expect(s.x + NODE.width).toBeLessThanOrEqual(layout.width - NODE.pad);
      expect(s.y + NODE.height).toBeLessThanOrEqual(layout.height - NODE.pad);
    }
  });

  it("mirrors columns for right-to-left reading", () => {
    const rtl = layoutDiagram(states, transitions, { rtl: true });
    for (const s of rtl.states) expect(s.x).toBe(layout.width - at(s.id).x - NODE.width);
    const first = rtl.transitions[0]!;
    expect(first.path.startsWith(`M ${rtl.states[0]!.x} `)).toBe(true);
  });

  it("skips transitions to states that are not drawn", () => {
    expect(layoutDiagram(states, [{ from: "Pending", to: "Missing", label: "x" }]).transitions).toEqual([]);
  });
});
