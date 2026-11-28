import { localize, type Localizable } from "../i18n/index.ts";
import type { DiagramState, DiagramTransition } from "../base/state-diagram.ts";

export interface MachineMove {
  target: string;
  guard?: string;
  meta?: { label?: string } & Record<string, unknown>;
}

export type MachineTarget = string | MachineMove | readonly (string | MachineMove)[];

export interface MachineState {
  type?: "final";
  description?: Localizable;
  meta?: { label?: Localizable };
  on?: Record<string, MachineTarget>;
}

export interface MachineConfig {
  id: string;
  initial: string;
  description?: Localizable;
  meta?: { events?: Record<string, Localizable>; guards?: Record<string, Localizable> };
  states: Record<string, MachineState>;
}

type TargetOf<T> = T extends string
  ? T
  : T extends { target: infer X extends string }
    ? X
    : T extends readonly (infer E)[]
      ? TargetOf<E>
      : never;

type GuardOf<T> = T extends { guard: infer G extends string } ? G : T extends readonly (infer E)[] ? GuardOf<E> : never;

type OnOf<C extends MachineConfig> = {
  [S in keyof C["states"]]: C["states"][S] extends { on: infer O } ? O[keyof O] : never;
}[keyof C["states"]];

export type StateOf<C extends MachineConfig> = keyof C["states"] & string;

export type EventOf<C extends MachineConfig> = {
  [S in keyof C["states"]]: C["states"][S] extends { on: infer O } ? keyof O & string : never;
}[keyof C["states"]];

export type GuardsOf<C extends MachineConfig> = GuardOf<OnOf<C>>;

type Unknown<C extends MachineConfig> = Exclude<TargetOf<OnOf<C>> | C["initial"], StateOf<C>>;

export type MachineErrors<C extends MachineConfig> = [Unknown<C>] extends [never]
  ? unknown
  : { "these targets are not states": Unknown<C> };

export function defineMachine<const C extends MachineConfig>(config: C & MachineErrors<C>): C {
  return config;
}

export const movesOf = (target: MachineTarget | undefined): MachineMove[] =>
  target === undefined
    ? []
    : (Array.isArray(target) ? target : [target]).map((t: string | MachineMove) =>
        typeof t === "string" ? { target: t } : t,
      );

export interface StateName {
  value: string;
  label: Localizable;
}

export function diagramOf(
  config: MachineConfig,
  names: readonly StateName[] = [],
): { states: DiagramState[]; transitions: DiagramTransition[] } {
  const named = new Map(names.map((n) => [n.value, n.label]));
  const events = config.meta?.events ?? {};
  const guards = config.meta?.guards ?? {};
  return {
    states: Object.entries(config.states).map(([id, s]) => ({
      id,
      label: s.meta?.label === "" ? "" : localize(s.meta?.label ?? named.get(id) ?? id),
      ...(id === config.initial ? { initial: true } : {}),
      ...(s.type === "final" ? { final: true } : {}),
    })),
    transitions: Object.entries(config.states).flatMap(([from, s]) =>
      Object.entries(s.on ?? {}).flatMap(([event, target]) =>
        movesOf(target).map((move) => ({
          from,
          to: move.target,
          label: move.meta?.label ?? (events[event] === undefined ? event : localize(events[event])),
          ...(move.guard
            ? { guard: guards[move.guard] === undefined ? move.guard : localize(guards[move.guard]) }
            : {}),
        })),
      ),
    ),
  };
}

export const machineBlock = (
  config: MachineConfig,
  { names, current }: { names?: readonly StateName[]; current?: string } = {},
) => ({
  label: localize(config.description ?? config.id),
  ...diagramOf(config, names),
  ...(current ? { current } : {}),
});

export function stepsDiagramOf(config: MachineConfig): { states: DiagramState[]; transitions: DiagramTransition[] } {
  const d = diagramOf(config);
  const into = new Map(d.transitions.map((t) => [t.to, t.label]));
  return {
    states: d.states.map((s) => (s.final || s.initial ? s : { ...s, label: into.get(s.id) ?? s.label })),
    transitions: d.transitions.map((t) => ({ ...t, label: "" })),
  };
}
