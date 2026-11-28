export interface DiagramState {
  id: string;
  label?: string;
  initial?: boolean;
  final?: boolean;
}

export interface DiagramTransition {
  from: string;
  to: string;
  label: string;
  guard?: string;
}

export interface PlacedState {
  id: string;
  rank: number;
  row: number;
  x: number;
  y: number;
  reachable: boolean;
}

export interface PlacedTransition extends DiagramTransition {
  back: boolean;
  path: string;
  labelX: number;
  labelY: number;
}

export interface DiagramLayout {
  states: PlacedState[];
  transitions: PlacedTransition[];
  width: number;
  height: number;
}

export const NODE = { width: 168, height: 44, gapX: 88, gapY: 32, pad: 16, loop: 28 } as const;

export function ranksOf(
  states: readonly DiagramState[],
  transitions: readonly DiagramTransition[],
): Map<string, number> {
  const ids = new Set(states.map((s) => s.id));
  const start = states.find((s) => s.initial)?.id ?? states[0]?.id;
  const rank = new Map<string, number>();
  if (start === undefined) return rank;
  rank.set(start, 0);
  const queue = [start];
  for (let i = 0; i < queue.length; i++) {
    const at = queue[i]!;
    for (const t of transitions)
      if (t.from === at && ids.has(t.to) && !rank.has(t.to)) {
        rank.set(t.to, rank.get(at)! + 1);
        queue.push(t.to);
      }
  }
  const last = Math.max(-1, ...rank.values()) + 1;
  for (const s of states) if (!rank.has(s.id)) rank.set(s.id, last);
  return rank;
}

export function layoutDiagram(
  states: readonly DiagramState[],
  transitions: readonly DiagramTransition[],
  { rtl = false }: { rtl?: boolean } = {},
): DiagramLayout {
  const rank = ranksOf(states, transitions);
  const start = states.find((s) => s.initial)?.id ?? states[0]?.id;
  const reachable = new Set<string>();
  if (start !== undefined) {
    const queue = [start];
    reachable.add(start);
    for (let i = 0; i < queue.length; i++)
      for (const t of transitions)
        if (t.from === queue[i] && rank.has(t.to) && !reachable.has(t.to)) {
          reachable.add(t.to);
          queue.push(t.to);
        }
  }
  const rows = new Map<number, number>();
  const ranks = Math.max(0, ...rank.values()) + 1;
  const tallest = Math.max(0, ...[...rank.values()].map((r) => states.filter((s) => rank.get(s.id) === r).length));
  const nodesHeight = tallest * NODE.height + Math.max(0, tallest - 1) * NODE.gapY;
  const width = NODE.pad * 2 + ranks * NODE.width + Math.max(0, ranks - 1) * NODE.gapX;
  const placed = states.map((s): PlacedState => {
    const r = rank.get(s.id)!;
    const row = rows.get(r) ?? 0;
    rows.set(r, row + 1);
    const left = NODE.pad + r * (NODE.width + NODE.gapX);
    return {
      id: s.id,
      rank: r,
      row,
      x: rtl ? width - left - NODE.width : left,
      y: NODE.pad + row * (NODE.height + NODE.gapY),
      reachable: reachable.has(s.id),
    };
  });
  const at = new Map(placed.map((p) => [p.id, p]));
  const backs = transitions.filter((t) => {
    const a = at.get(t.from);
    const b = at.get(t.to);
    return a && b && b.rank <= a.rank;
  }).length;
  const floor = NODE.pad + nodesHeight;
  const height = floor + NODE.pad + (backs ? NODE.loop * Math.min(backs, 6) : 0);
  let lane = 0;
  const lines = transitions.flatMap((t): PlacedTransition[] => {
    const a = at.get(t.from);
    const b = at.get(t.to);
    if (!a || !b) return [];
    const back = b.rank <= a.rank;
    if (!back) {
      const sx = rtl ? a.x : a.x + NODE.width;
      const ex = rtl ? b.x + NODE.width : b.x;
      const sy = a.y + NODE.height / 2;
      const ey = b.y + NODE.height / 2;
      const bend = (ex - sx) / 2;
      return [
        {
          ...t,
          back,
          path: `M ${sx} ${sy} C ${sx + bend} ${sy}, ${ex - bend} ${ey}, ${ex} ${ey}`,
          labelX: (sx + ex) / 2,
          labelY: (sy + ey) / 2,
        },
      ];
    }
    lane = (lane % 6) + 1;
    const sx = a.x + NODE.width / 2;
    const ex = b.x + NODE.width / 2;
    const sy = a.y + NODE.height;
    const ey = b.y + NODE.height;
    const low = floor + NODE.loop * lane - NODE.loop / 2;
    return [
      {
        ...t,
        back,
        path: `M ${sx} ${sy} C ${sx} ${low}, ${ex} ${low}, ${ex} ${ey}`,
        labelX: (sx + ex) / 2,
        labelY: (sy + ey) / 8 + (low * 3) / 4,
      },
    ];
  });
  return { states: placed, transitions: lines, width, height };
}
