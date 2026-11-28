import type { CollectionBeforeChangeHook, PayloadRequest } from "payload";
import { setup, transition } from "xstate";
import { localize, type Locale } from "../i18n/index.ts";
import { ruleError, scalar } from "./helpers.ts";
import { movesOf, type GuardsOf, type MachineConfig, type StateOf } from "../contracts/machines.ts";

export type Guard<X> = (context: X) => boolean;

export interface MoveContext {
  doc: Record<string, unknown>;
  previous: Record<string, unknown>;
  req: PayloadRequest;
}

export interface Flow<C extends MachineConfig, X> {
  config: C;
  can(from: string, to: string, context: X): boolean;
  next(from: string, context: X): StateOf<C>[];
}

const xstateConfig = (config: MachineConfig) => ({
  id: config.id,
  initial: config.initial,
  context: {},
  states: Object.fromEntries(
    Object.entries(config.states).map(([id, s]) => [
      id,
      {
        ...(s.type ? { type: s.type } : {}),
        on: Object.fromEntries(
          Object.entries(s.on ?? {}).map(([event, target]) => [
            event,
            movesOf(target).map((m) => ({ target: m.target, ...(m.guard ? { guard: m.guard } : {}) })),
          ]),
        ),
      },
    ]),
  ),
});

export function machineOf<C extends MachineConfig, X = MoveContext>(
  config: C,
  guards: Record<GuardsOf<C>, Guard<X>>,
): Flow<C, X> {
  const impl = Object.fromEntries(
    Object.entries(guards as Record<string, Guard<X>>).map(([name, g]) => [
      name,
      ({ context }: { context: { input?: X } }) => g(context.input as X),
    ]),
  );
  const machine = setup({ guards: impl as never }).createMachine(xstateConfig(config) as never);
  const reach = (from: string, event: string, context: X) => {
    const snapshot = machine.resolveState({ value: from, context: { input: context } } as never);
    const [after] = transition(machine, snapshot, { type: event });
    return after.value as string;
  };
  return {
    config,
    can(from, to, context) {
      if (from === to) return true;
      const state = config.states[from];
      if (!state) return false;
      return Object.entries(state.on ?? {}).some(
        ([event, target]) => movesOf(target).some((m) => m.target === to) && reach(from, event, context) === to,
      );
    },
    next(from, context) {
      const state = config.states[from];
      if (!state) return [];
      return [...new Set(Object.keys(state.on ?? {}).map((event) => reach(from, event, context)))].filter(
        (s) => s !== from,
      ) as StateOf<C>[];
    },
  };
}

const labelOf = (config: MachineConfig, state: string, l: Locale) => {
  const label = config.states[state]?.meta?.label;
  return label === undefined ? state : localize(label, l);
};

export interface Move {
  machine: string;
  from: string;
  to: string;
}

export const moves = new Set<(move: Move) => void>();

export function moveHook<C extends MachineConfig>(
  flow: Flow<C, MoveContext>,
  field: string,
): CollectionBeforeChangeHook {
  return ({ data, originalDoc, operation, req }) => {
    if (operation !== "update" || req.context?.seed || !data) return data;
    const previous = (originalDoc ?? {}) as Record<string, unknown>;
    const from = scalar(previous[field]);
    const to = field in data ? scalar(data[field]) : from;
    if (!from || from === to) return data;
    const context: MoveContext = { doc: { ...previous, ...data }, previous, req };
    if (flow.can(from, to, context)) {
      for (const seen of moves) seen({ machine: flow.config.id, from, to });
      return data;
    }
    const l: Locale = req.locale === "ar" ? "ar" : "en";
    const name = (s: string) => `"${labelOf(flow.config, s, l)}"`;
    const guards = Object.values(flow.config.states[from]?.on ?? {})
      .flatMap(movesOf)
      .filter((m) => m.target === to && m.guard)
      .map((m) => {
        const g = flow.config.meta?.guards?.[m.guard!];
        return g === undefined ? m.guard! : localize(g, l);
      });
    if (guards.length)
      throw ruleError(
        l === "ar"
          ? `الانتقال من ${name(from)} إلى ${name(to)} يتطلب: ${guards.join("، ")}.`
          : `Moving from ${name(from)} to ${name(to)} needs: ${guards.join(", ")}.`,
      );
    const next = flow.next(from, context).map(name);
    throw ruleError(
      l === "ar"
        ? `لا يمكن الانتقال من ${name(from)} إلى ${name(to)}.${next.length ? ` الممكن: ${next.join("، ")}.` : ""}`
        : `${name(to)} can't follow ${name(from)}.${next.length ? ` From there it can move to ${next.join(", ")}.` : ""}`,
    );
  };
}
