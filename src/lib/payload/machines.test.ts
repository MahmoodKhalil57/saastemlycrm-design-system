import { describe, expect, it } from "vite-plus/test";
import { defineMachine, diagramOf } from "../contracts/machines.ts";
import { machineOf, moveHook, type MoveContext } from "./machines.ts";

const approval = defineMachine({
  id: "approval",
  initial: "Pending",
  meta: {
    events: { approve: { en: "Approve", ar: "اعتماد" } },
    guards: { anotherApprover: { en: "another approver", ar: "معتمد آخر" } },
  },
  states: {
    Pending: { on: { approve: "Approved 1 of 2", reject: "Rejected" } },
    "Approved 1 of 2": {
      on: { approve: { target: "Approved", guard: "anotherApprover" }, reject: "Rejected" },
    },
    Approved: { type: "final" },
    Rejected: { type: "final", meta: { label: { en: "Rejected", ar: "مرفوض" } } },
  },
});

interface Decision {
  first?: string;
  by: string;
}

const flow = machineOf<typeof approval, Decision>(approval, {
  anotherApprover: ({ first, by }) => first !== by,
});

describe("machineOf", () => {
  it("allows a move only along a transition", () => {
    expect(flow.can("Pending", "Approved 1 of 2", { by: "a" })).toBe(true);
    expect(flow.can("Pending", "Approved", { by: "a" })).toBe(false);
    expect(flow.can("Approved", "Pending", { by: "a" })).toBe(false);
  });

  it("checks the guard of a guarded move", () => {
    expect(flow.can("Approved 1 of 2", "Approved", { first: "a", by: "b" })).toBe(true);
    expect(flow.can("Approved 1 of 2", "Approved", { first: "a", by: "a" })).toBe(false);
  });

  it("always allows staying put and refuses unknown states", () => {
    expect(flow.can("Approved", "Approved", { by: "a" })).toBe(true);
    expect(flow.can("Lost", "Approved", { by: "a" })).toBe(false);
  });

  it("lists where a record can go next", () => {
    expect(flow.next("Pending", { by: "a" }).sort()).toEqual(["Approved 1 of 2", "Rejected"]);
    expect(flow.next("Approved 1 of 2", { first: "a", by: "a" })).toEqual(["Rejected"]);
    expect(flow.next("Approved", { by: "a" })).toEqual([]);
  });
});

describe("diagramOf", () => {
  it("turns a machine into labelled states and transitions", () => {
    const d = diagramOf(approval);
    expect(d.states.map((s) => [s.id, s.label, !!s.initial, !!s.final])).toEqual([
      ["Pending", "Pending", true, false],
      ["Approved 1 of 2", "Approved 1 of 2", false, false],
      ["Approved", "Approved", false, true],
      ["Rejected", "Rejected", false, true],
    ]);
    expect(d.transitions).toEqual([
      { from: "Pending", to: "Approved 1 of 2", label: "Approve" },
      { from: "Pending", to: "Rejected", label: "reject" },
      { from: "Approved 1 of 2", to: "Approved", label: "Approve", guard: "another approver" },
      { from: "Approved 1 of 2", to: "Rejected", label: "reject" },
    ]);
  });
});

describe("moveHook", () => {
  const guarded = machineOf<typeof approval, MoveContext>(approval, {
    anotherApprover: ({ doc, previous }) => doc.by !== previous.by,
  });
  const hook = moveHook(guarded, "status");
  const run = (previous: Record<string, unknown>, data: Record<string, unknown>, extra: object = {}) =>
    hook({
      data,
      originalDoc: previous,
      operation: "update",
      req: { context: {}, locale: "en", ...extra },
    } as never);

  it("lets an allowed move and an unchanged value through", () => {
    expect(run({ status: "Pending" }, { status: "Approved 1 of 2" })).toEqual({ status: "Approved 1 of 2" });
    expect(run({ status: "Approved" }, { note: "x" })).toEqual({ note: "x" });
  });

  it("refuses a move with no transition and says where it can go", () => {
    expect(() => run({ status: "Pending" }, { status: "Approved" })).toThrow(
      `"Approved" can't follow "Pending". From there it can move to "Approved 1 of 2", "Rejected".`,
    );
    expect(() => run({ status: "Approved" }, { status: "Rejected" })).toThrow(`"Rejected" can't follow "Approved".`);
  });

  it("names the guard a refused move needs, in the reader's language", () => {
    expect(() => run({ status: "Approved 1 of 2", by: "a" }, { status: "Approved", by: "a" })).toThrow(
      'Moving from "Approved 1 of 2" to "Approved" needs: another approver.',
    );
    expect(() =>
      run({ status: "Approved 1 of 2", by: "a" }, { status: "Approved", by: "a" }, { locale: "ar" }),
    ).toThrow("يتطلب: معتمد آخر");
  });

  it("leaves seeding and creating alone", () => {
    expect(run({ status: "Pending" }, { status: "Approved" }, { context: { seed: true } })).toEqual({
      status: "Approved",
    });
    expect(hook({ data: { status: "Approved" }, operation: "create", req: { context: {} } } as never)).toEqual({
      status: "Approved",
    });
  });
});
